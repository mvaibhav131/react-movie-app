import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import https from 'node:https'

const file = new URL('.env.local', import.meta.url)
const line = existsSync(file) ? readFileSync(file, 'utf8').split(/\r?\n/).find((l) => l.startsWith('VITE_TMDB_TOKEN=')) : ''
const token = (process.env.VITE_TMDB_TOKEN || line.slice(line.indexOf('=') + 1)).trim().replace(/^["']|["']$/g, '')
const dns = await (await fetch('https://dns.google/resolve?name=api.themoviedb.org&type=A')).json()
const host = dns.Answer.find((a) => a.type === 1).data
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const get = async (path, params = {}) => {
  for (let attempt = 1; attempt < 6; attempt += 1) {
    try {
      const res = await new Promise((resolve, reject) => {
        const url = new URL(`https://api.themoviedb.org/3${path}`)
        Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v))
        const req = https.request({ host, servername: url.hostname, path: url.pathname + url.search, headers: { Host: url.hostname, Authorization: `Bearer ${token}` }, timeout: 30000 }, (r) => {
          let body = ''
          r.on('data', (c) => (body += c))
          r.on('end', () => resolve({ status: r.statusCode, body }))
        })
        req.on('error', reject)
        req.on('timeout', () => req.destroy(new Error('timeout')))
        req.end()
      })
      if (res.status === 200) return JSON.parse(res.body)
      if (res.status === 404) return null
      await sleep(500 * attempt)
    } catch {
      await sleep(500 * attempt)
    }
  }
  return null
}
const pool = async (items, worker, n = 6) => {
  const out = new Array(items.length)
  let next = 0
  await Promise.all(Array.from({ length: n }, async () => { while (next < items.length) { const i = next++; out[i] = await worker(items[i]) } }))
  return out
}

const rows = []
for (const lang of ['ta', 'te', 'kn', 'ml']) {
  const first = await get('/discover/movie', { with_original_language: lang, 'vote_count.gte': 5, 'primary_release_date.lte': '2026-12-11', 'with_runtime.gte': 60, include_adult: 'false', sort_by: 'popularity.desc', page: 1 })
  const pages = await pool(Array.from({ length: first.total_pages - 1 }, (_, i) => i + 2), (page) => get('/discover/movie', { with_original_language: lang, 'vote_count.gte': 5, 'primary_release_date.lte': '2026-12-11', 'with_runtime.gte': 60, include_adult: 'false', sort_by: 'popularity.desc', page }))
  const ids = [...new Set([first, ...pages].flatMap((p) => (p?.results || []).map((m) => m.id)))]
  console.log(lang, ids.length)
  const details = await pool(ids, (id) => get(`/movie/${id}`, { language: 'en-US', append_to_response: 'release_dates,translations' }))
  details.filter(Boolean).forEach((m) => {
    const rel = (m.release_dates?.results || []).some((c) => (c.release_dates || []).some((r) => r.iso_639_1 === 'hi'))
    const tr = (m.translations?.translations || []).find((t) => t.iso_639_1 === 'hi')
    rows.push({ id: m.id, t: m.title, ot: m.original_title, l: m.original_language, d: m.release_date, v: m.vote_count, r: m.vote_average, pop: m.popularity, rt: m.runtime, rel, tr: !!tr?.data?.title, trTitle: tr?.data?.title || '', trOverview: !!tr?.data?.overview, poster: !!m.poster_path, trCountry: tr?.iso_3166_1 })
  })
}
writeFileSync(new URL('.scratch-probe.json', import.meta.url), JSON.stringify(rows))
console.log('rows', rows.length)
