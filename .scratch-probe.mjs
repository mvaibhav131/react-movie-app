import { existsSync, readFileSync } from 'node:fs'
import https from 'node:https'

const file = new URL('.env.local', import.meta.url)
const line = existsSync(file) ? readFileSync(file, 'utf8').split(/\r?\n/).find((l) => l.startsWith('VITE_TMDB_TOKEN=')) : ''
const token = (process.env.VITE_TMDB_TOKEN || line.slice(line.indexOf('=') + 1)).trim().replace(/^["']|["']$/g, '')

const dns = await (await fetch('https://dns.google/resolve?name=api.themoviedb.org&type=A')).json()
const host = dns.Answer.find((a) => a.type === 1).data
const get = (path, params) =>
  new Promise((resolve, reject) => {
    const url = new URL(`https://api.themoviedb.org/3${path}`)
    Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v))
    const req = https.request({ host, servername: url.hostname, path: url.pathname + url.search, headers: { Host: url.hostname, Authorization: `Bearer ${token}` } }, (res) => {
      let body = ''
      res.on('data', (c) => (body += c))
      res.on('end', () => resolve(JSON.parse(body)))
    })
    req.on('error', reject)
    req.end()
  })

for (const votes of [0, 5, 15, 50, 100]) {
  const res = await get('/discover/movie', { with_original_language: 'ta', 'vote_count.gte': votes, 'primary_release_date.lte': '2026-12-11', 'with_runtime.gte': 60, include_adult: 'false', language: 'en-US' })
  console.log('ta votes>=', votes, res.total_results, res.total_pages)
}
const res = await get('/discover/movie', { with_original_language: 'ta', 'vote_count.gte': 15, 'primary_release_date.lte': '2026-12-11', include_adult: 'false', language: 'en-US' })
console.log('no runtime filter', res.total_results, res.total_pages)
const res2 = await get('/discover/movie', { with_original_language: 'ta', 'vote_count.gte': 15, language: 'en-US' })
console.log('only votes+lang', res2.total_results, res2.total_pages)
