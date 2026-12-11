import { readFileSync } from 'node:fs'

const rows = JSON.parse(readFileSync(new URL('.scratch-probe.json', import.meta.url), 'utf8'))
const bucket = (v) => (v >= 500 ? '500+' : v >= 200 ? '200-499' : v >= 100 ? '100-199' : v >= 50 ? '50-99' : v >= 30 ? '30-49' : v >= 15 ? '15-29' : '5-14')
const table = {}
for (const r of rows) {
  const b = bucket(r.v)
  table[b] ||= { n: 0, rel: 0, tr: 0, trOnly: 0, trOnly2005: 0 }
  table[b].n += 1
  if (r.rel) table[b].rel += 1
  if (r.tr) table[b].tr += 1
  if (r.tr && !r.rel) table[b].trOnly += 1
  if (r.tr && !r.rel && Number(r.d.slice(0, 4)) >= 2005) table[b].trOnly2005 += 1
}
console.table(table)
const show = (title, list) => {
  console.log(`\n== ${title} (${list.length})`)
  list.slice(0, 60).forEach((r) => console.log(`${r.l} ${r.d.slice(0, 4)} v${r.v} ${r.t} | hi: ${r.trTitle} | rel:${r.rel} ovw:${r.trOverview} ${r.trCountry}`))
}
const arg = process.argv[2]
if (arg === 'tr') show('tr only, 30-99 votes, 2005+', rows.filter((r) => r.tr && !r.rel && r.v >= 30 && r.v < 100 && Number(r.d.slice(0, 4)) >= 2005).sort((a, b) => b.v - a.v))
if (arg === 'tr100') show('tr only, 100+ votes, 2005+', rows.filter((r) => r.tr && !r.rel && r.v >= 100 && Number(r.d.slice(0, 4)) >= 2005).sort((a, b) => b.v - a.v))
if (arg === 'low') show('tr only, 5-29 votes, 2005+', rows.filter((r) => r.tr && !r.rel && r.v < 30 && Number(r.d.slice(0, 4)) >= 2005).sort((a, b) => b.v - a.v))
if (arg === 'old') show('tr only, pre-2005', rows.filter((r) => r.tr && !r.rel && Number(r.d.slice(0, 4)) < 2005).sort((a, b) => b.v - a.v))
if (arg === 'big') show('100+ votes, no evidence', rows.filter((r) => !r.tr && !r.rel && r.v >= 100).sort((a, b) => b.v - a.v))
if (arg === 'rel') show('rel', rows.filter((r) => r.rel).sort((a, b) => b.v - a.v))
