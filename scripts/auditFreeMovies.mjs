/**
 * Audits public/free-movies.json against what its uploads are today and reports every source
 * that no longer deserves a place in the index:
 *
 *   - taken down or no longer embeddable (YouTube oembed; no API key needed)
 *   - renamed so the title no longer names the film it is indexed under
 *   - titled with a year the film doesn't have
 *   - crediting cast that isn't in the film's TMDB cast or crew (a borrowed name)
 *
 *   node scripts/auditFreeMovies.mjs                    print the report
 *   node scripts/auditFreeMovies.mjs --fix              drop the flagged sources
 *   node scripts/auditFreeMovies.mjs --only=shemaroo     only channels matching a name
 *
 * Needs VITE_TMDB_TOKEN in .env.local for the cast check; without it the other checks still run.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'
import { matchTitle, parseVideoTitle, yearFits } from '../src/services/freeMovies/match.js'
import { castContradictions, personsNamedInTitle } from '../src/services/freeMovies/verify.js'
import { normalizeText } from '../src/utils/url.js'

const root = fileURLToPath(new URL('..', import.meta.url))
const { values: args } = parseArgs({ options: { fix: { type: 'boolean' }, only: { type: 'string' }, out: { type: 'string' } } })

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

const OUT = args.out || `${root}public/free-movies.json`
const index = JSON.parse(readFileSync(OUT, 'utf8'))
const channels = index.channels || []
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/* ── YouTube oembed: what is this upload today? ──────────── */
const oembed = async (videoId) => {
  const url = `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`
  for (let attempt = 1; ; attempt += 1) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(15_000) })
      if ([401, 403, 404].includes(res.status)) return { gone: true, status: res.status }
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return { title: (await res.json()).title }
    } catch (error) {
      if (attempt >= 4) return { error: error.message }
      await sleep(800 * attempt)
    }
  }
}

/* ── TMDB ───────────────────────────────────────────────── */
const tmdb = async (path, params = {}) => {
  if (!TMDB_TOKEN) return null
  const url = new URL(`https://api.themoviedb.org/3${path}`)
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v))
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      const res = await fetch(url, { headers: { Authorization: `Bearer ${TMDB_TOKEN}`, accept: 'application/json' }, signal: AbortSignal.timeout(30_000) })
      if (res.status === 200) return res.json()
      if (res.status === 404) return null
      if (res.status === 429 || res.status >= 500) {
        await sleep(400 * attempt * attempt)
        continue
      }
      throw new Error(`TMDB ${path} failed: ${res.status}`)
    } catch (error) {
      if (attempt === 5 || String(error.message).startsWith('TMDB')) throw error
      await sleep(800 * attempt)
    }
  }
  throw new Error(`TMDB ${path} kept failing`)
}

const detailsCache = new Map()
const creditsCache = new Map()
const personCache = new Map()

const movieDetails = (id) => {
  if (!detailsCache.has(id)) detailsCache.set(id, tmdb(`/movie/${id}`, { language: 'en-US' }))
  return detailsCache.get(id)
}
const movieCredits = (id) => {
  if (!creditsCache.has(id)) creditsCache.set(id, tmdb(`/movie/${id}/credits`, { language: 'en-US' }))
  return creditsCache.get(id)
}
const searchPerson = (name) => {
  const key = normalizeText(name)
  if (!personCache.has(key)) personCache.set(key, tmdb('/search/person', { query: name, include_adult: 'false' }).then((res) => res?.results || []).catch(() => []))
  return personCache.get(key)
}

/* ── Audit ──────────────────────────────────────────────── */
const wanted = (args.only || '')
  .split(',')
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean)
const inScope = (movie) => !wanted.length || movie.s.some((s) => wanted.some((w) => String(channels[s[1]] || '').toLowerCase().includes(w)))
const movies = index.movies.filter(inScope)

const auditSource = async (movie, details, credits, source) => {
  const [videoId, channelIndex] = source
  const channel = String(channels[channelIndex] || '')
  const info = await oembed(videoId)
  if (info.gone) return { problem: `${videoId} can no longer be played here (HTTP ${info.status})` }
  if (info.error) return { keep: true, problem: `${videoId} could not be checked (${info.error})` }

  const parsed = parseVideoTitle(info.title)
  const film = { title: details?.title, original_title: details?.original_title }
  // The stored title is checked too, so a film TMDB has since renamed doesn't flag its own uploads.
  const namesFilm = (name) => matchTitle(name, film) || matchTitle(name, { title: movie.t })
  if (!parsed.names.some(namesFilm)) return { problem: `${videoId} is now titled “${info.title}”, which no longer names “${movie.t}”` }
  if (!yearFits(parsed.year, details?.release_date || movie.d)) return { problem: `${videoId} says ${parsed.year}, but “${movie.t}” is from ${String(movie.d).slice(0, 4)}` }

  if (credits && (credits.cast?.length || 0) >= 3) {
    const groups = await personsNamedInTitle(info.title, { filmTitle: film.title || movie.t, searchPerson, blocked: [channel] })
    const contradictions = castContradictions(groups, credits)
    if (contradictions.length) return { problem: `${videoId} credits ${contradictions.map((g) => g.candidate).join(', ')} — not the cast of “${movie.t}”` }
  }
  return {}
}

const CONCURRENCY = 8
let cursor = 0
let done = 0
const flagged = []
const keepById = new Map()

const worker = async () => {
  while (cursor < movies.length) {
    const movie = movies[cursor]
    cursor += 1
    const problems = []
    const keep = []
    let details = null
    let credits = null
    let tmdbReached = false
    try {
      ;[details, credits] = await Promise.all([movieDetails(movie.id), movieCredits(movie.id)])
      tmdbReached = true
    } catch (error) {
      problems.push(`TMDB could not be reached (${error.message}); sources kept`)
    }
    const filmGone = tmdbReached && TMDB_TOKEN && details === null
    if (filmGone) problems.push('TMDB no longer knows this film')
    for (const source of movie.s) {
      const result = filmGone ? { problem: 'film is gone from TMDB' } : await auditSource(movie, details, credits, source)
      if (result.problem) problems.push(result.problem)
      if (!result.problem || result.keep) keep.push(source)
    }
    if (problems.length) {
      flagged.push(movie.t)
      console.log(`[flag] ${movie.t} (${String(movie.d).slice(0, 4)})`)
      problems.forEach((problem) => console.log(`   - ${problem}`))
    }
    if (args.fix) keepById.set(movie.id, keep)
    done += 1
    if (done % 50 === 0) console.log(`... ${done}/${movies.length} films checked`)
  }
}

console.log(`Checking ${movies.length} films (${movies.reduce((n, m) => n + m.s.length, 0)} sources) in ${OUT}`)
await Promise.all(Array.from({ length: Math.min(CONCURRENCY, movies.length) }, worker))

if (args.fix) {
  index.movies = index.movies
    .filter((m) => !keepById.has(m.id) || keepById.get(m.id).length)
    .map((m) => (keepById.has(m.id) ? { ...m, s: keepById.get(m.id) } : m))
  writeFileSync(OUT, `${JSON.stringify(index)}\n`)
}

const sourcesBefore = movies.reduce((n, m) => n + m.s.length, 0)
const dropped = args.fix ? movies.reduce((n, m) => n + m.s.length - (keepById.get(m.id)?.length ?? m.s.length), 0) : 0
console.log(`\n${movies.length} films, ${sourcesBefore} sources checked; ${flagged.length} films flagged${args.fix ? `, ${dropped} sources dropped` : ' (run again with --fix to drop them)'}`)
