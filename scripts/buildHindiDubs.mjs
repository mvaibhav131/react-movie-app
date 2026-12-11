/**
 * Builds public/hindi-dubbed.json: Tamil, Telugu, Kannada, Malayalam and English (Hollywood) films that TMDB shows evidence of a
 * Hindi dub for (a release in Hindi, or a Hindi translation of a well-voted post-2004 film; for English films the translation also
 * needs a release in India; see src/services/hindiDubs/evidence.js).
 * Films whose Hindi dub is an official YouTube upload live in public/free-movies.json; only their votes and genres are stored here.
 *
 *   npm run build:hindi-dubs                          every language
 *   npm run build:hindi-dubs -- --langs=ta,en         only those languages, keeping the others from the existing file
 *   npm run build:hindi-dubs -- --min-votes=30        discover South Indian films with at least 30 votes (default 15)
 *   npm run build:hindi-dubs -- --max-pages=100       at most 100 discover pages (2000 films) per search (default 500, TMDB's limit)
 *
 * Needs VITE_TMDB_TOKEN (environment or .env.local). Costs one TMDB request per candidate film, so a full run takes several minutes.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import https from 'node:https'
import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'
import { DUB_LANGUAGES, MIN_RUNTIME_MINUTES, daysBefore, hindiDubEntry, translationRule } from '../src/services/hindiDubs/evidence.js'

const root = fileURLToPath(new URL('..', import.meta.url))
const { values: args } = parseArgs({
  options: { langs: { type: 'string' }, 'min-votes': { type: 'string' }, 'max-pages': { type: 'string' }, out: { type: 'string' } },
})

const readEnvFile = (name) => {
  const file = `${root}${name}`
  if (!existsSync(file)) return {}
  return Object.fromEntries(
    readFileSync(file, 'utf8')
      .split(/\r?\n/)
      .filter((line) => line.includes('=') && !line.trim().startsWith('#'))
      .map((line) => [line.slice(0, line.indexOf('=')).trim(), line.slice(line.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '')])
  )
}
const env = { ...readEnvFile('.env'), ...readEnvFile('.env.local'), ...process.env }
const TMDB_TOKEN = env.VITE_TMDB_TOKEN
if (!TMDB_TOKEN) {
  console.error('Set VITE_TMDB_TOKEN in .env.local first.')
  process.exit(1)
}

const OUT = args.out || `${root}public/hindi-dubbed.json`
const FREE_MOVIES = `${root}public/free-movies.json`
const MIN_VOTES = Number(args['min-votes']) || 15
const MAX_PAGES = Math.min(Number(args['max-pages']) || 500, 500)
const CONCURRENCY = 6
const MAX_FAILED_SHARE = 0.02
const langs = (args.langs || DUB_LANGUAGES.join(','))
  .split(',')
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean)
const unknown = langs.filter((code) => !DUB_LANGUAGES.includes(code))
if (!langs.length || unknown.length) {
  console.error(`--langs must be a list of: ${DUB_LANGUAGES.join(', ')}`)
  process.exit(1)
}
const today = new Date().toISOString().slice(0, 10)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/* ── TMDB helpers ────────────────────────────────────────── */
const fetchWithRetry = async (url, options) => {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await fetch(url, { ...options, signal: AbortSignal.timeout(30_000) })
    } catch (error) {
      if (attempt >= 5) throw error
      await sleep(1000 * attempt)
    }
  }
}

/** Some ISPs (e.g. Jio) return a dead address for api.themoviedb.org, so its IP is looked up over DNS-over-HTTPS and used directly. */
let tmdbAddress = null
const resolveTmdbAddress = async () => {
  if (!tmdbAddress) {
    const res = await fetchWithRetry('https://dns.google/resolve?name=api.themoviedb.org&type=A')
    const record = (await res.json()).Answer?.find((answer) => answer.type === 1)
    if (!record) throw new Error('Could not resolve api.themoviedb.org')
    tmdbAddress = record.data
  }
  return tmdbAddress
}

const tmdbRequest = async (url) => {
  const host = await resolveTmdbAddress()
  return new Promise((resolve, reject) => {
    const request = https.request(
      { host, servername: url.hostname, path: `${url.pathname}${url.search}`, method: 'GET', timeout: 30_000, headers: { Host: url.hostname, Authorization: `Bearer ${TMDB_TOKEN}`, accept: 'application/json' } },
      (res) => {
        let body = ''
        res.setEncoding('utf8')
        res.on('data', (chunk) => {
          body += chunk
        })
        res.on('end', () => resolve({ status: res.statusCode, body }))
      }
    )
    request.on('timeout', () => request.destroy(new Error('TMDB request timed out')))
    request.on('error', reject)
    request.end()
  })
}

const tmdb = async (path, params = {}) => {
  const url = new URL(`https://api.themoviedb.org/3${path}`)
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v))
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    let res
    try {
      res = await tmdbRequest(url)
    } catch (error) {
      if (attempt === 5) throw error
      await sleep(800 * attempt)
      continue
    }
    if (res.status === 200) return JSON.parse(res.body)
    if (res.status === 404) return null
    if (res.status === 429 || res.status >= 500) {
      await sleep(500 * attempt * attempt)
      continue
    }
    throw new Error(`TMDB ${path} failed: ${res.status}`)
  }
  throw new Error(`TMDB ${path} kept failing`)
}

const mapPool = async (items, worker) => {
  const results = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
      while (next < items.length) {
        const index = next
        next += 1
        results[index] = await worker(items[index], index)
      }
    })
  )
  return results
}

/* ── Discovery ───────────────────────────────────────────── */
const discoverPage = (language, filters, page) =>
  tmdb('/discover/movie', {
    with_original_language: language,
    sort_by: 'popularity.desc',
    'primary_release_date.lte': today,
    'with_runtime.gte': MIN_RUNTIME_MINUTES,
    include_adult: 'false',
    include_video: 'false',
    language: 'en-US',
    ...filters,
    page,
  })

/**
 * What to search for a language. South Indian films: everything with a few votes. English has far too many films for that, so it
 * searches only the ones that can pass the translation rule: well-voted ones, and the recent ones with fewer votes.
 */
const searches = (language) => {
  const rule = translationRule(language)
  if (!rule.needsIndiaRelease) return [{ 'vote_count.gte': MIN_VOTES }]
  return [
    { 'vote_count.gte': rule.minVotes, 'primary_release_date.gte': `${rule.minYear}-01-01` },
    { 'vote_count.gte': rule.recentVotes, 'primary_release_date.gte': daysBefore(today, rule.recentDays) },
  ]
}

const discoverSearch = async (language, filters) => {
  const first = await discoverPage(language, filters, 1)
  const pages = Math.min(first?.total_pages || 0, MAX_PAGES)
  const rest = await mapPool(Array.from({ length: Math.max(0, pages - 1) }, (_, i) => i + 2), (page) => discoverPage(language, filters, page))
  return [first, ...rest].flatMap((res) => (res?.results || []).map((movie) => movie.id))
}

/** Ids of the films to check. */
const discoverIds = async (language) => {
  const found = []
  for (const filters of searches(language)) found.push(...(await discoverSearch(language, filters)))
  return [...new Set(found)]
}

const loadYoutubeDubIds = () => {
  if (!existsSync(FREE_MOVIES)) return []
  const { movies = [] } = JSON.parse(readFileSync(FREE_MOVIES, 'utf8'))
  return movies.filter((m) => DUB_LANGUAGES.includes(m.l) && m.s?.some((s) => s[3] === 'hi')).map((m) => m.id)
}

const readPrevious = () => {
  if (!existsSync(OUT)) return { movies: [] }
  try {
    return JSON.parse(readFileSync(OUT, 'utf8'))
  } catch {
    return { movies: [] }
  }
}

/* ── Main ────────────────────────────────────────────────── */
const youtubeIds = new Set(loadYoutubeDubIds())
const previous = langs.length === DUB_LANGUAGES.length ? { movies: [] } : readPrevious()
const kept = (previous.movies || []).filter((m) => !langs.includes(m.l))
const found = new Map(kept.map((m) => [m.id, m]))
const tally = {}
let candidates = 0
let failed = 0

for (const language of langs) {
  const ids = (await discoverIds(language)).filter((id) => !youtubeIds.has(id))
  candidates += ids.length
  console.log(`${language}: ${ids.length} candidate films (released, ${MIN_RUNTIME_MINUTES}+ min)`)
  let done = 0
  const entries = await mapPool(ids, async (id) => {
    let entry = null
    try {
      const movie = await tmdb(`/movie/${id}`, { language: 'en-US', append_to_response: 'release_dates,translations' })
      entry = movie ? hindiDubEntry(movie, today) : null
    } catch (error) {
      failed += 1
      console.error(`  ${id}: ${error.message}${error.cause ? ` (${error.cause.code || error.cause.message})` : ''}`)
    }
    done += 1
    if (done % 250 === 0) console.log(`  ${language}: checked ${done}/${ids.length}`)
    return entry
  })
  tally[language] = { rel: 0, tr: 0 }
  entries.filter(Boolean).forEach((entry) => {
    found.set(entry.id, entry)
    tally[language][entry.e] += 1
  })
  console.log(`${language}: ${tally[language].rel} with a Hindi release, ${tally[language].tr} with a Hindi translation`)
}

if (failed > Math.max(3, candidates * MAX_FAILED_SHARE)) {
  console.error(`\n${failed} of ${candidates} requests failed, so nothing was written. Run it again.`)
  process.exit(1)
}

// Films with an official Hindi-dub upload are listed by free-movies.json; the app needs their votes and genres for sorting and filtering.
const youtube = (
  await mapPool([...youtubeIds], async (id) => {
    try {
      const movie = await tmdb(`/movie/${id}`, { language: 'en-US' })
      return movie ? { id, v: Number(movie.vote_count) || 0, g: (movie.genres || []).map((g) => g.id) } : null
    } catch {
      return null
    }
  })
)
  .filter(Boolean)
  .sort((a, b) => a.id - b.id)

const movies = [...found.values()].sort((a, b) => b.d.localeCompare(a.d) || a.id - b.id)
writeFileSync(OUT, `${JSON.stringify({ version: 1, generatedAt: today, yt: youtube, movies })}\n`)
console.log(`\n${movies.length} films (+ ${youtube.length} on YouTube) -> ${OUT}`)
const summary = {}
movies.forEach((m) => {
  summary[m.l] ||= { rel: 0, tr: 0 }
  summary[m.l][m.e] += 1
})
console.table(summary)
