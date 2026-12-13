import { normalizeText } from '../utils/url.js'

/**
 * Query handling for search: TMDB has no typo tolerance and no year in its multi search, so the
 * query is split into a title and a year here, and misspelt titles are matched through
 * spelling variants that are then ranked by how close they are to what was typed.
 */

const YEAR_TOKEN = /^\(?((?:19|20)\d{2})\)?$/

/**
 * Splits "ghatak 2025" or "war (2019)" into the title and the release year. Only a trailing year counts: a lone
 * number is a title ("1917"), a leading one is too ("2001: A Space Odyssey"), and so is a number past the near
 * future ("Blade Runner 2049").
 * @returns {{ title: string, year: number | null }}
 */
export const parseSearchQuery = (raw, { maxYear = new Date().getFullYear() + 2 } = {}) => {
  const text = String(raw || '').trim().replace(/\s+/g, ' ')
  const words = text.split(' ').filter(Boolean)
  const year = Number(YEAR_TOKEN.exec(words[words.length - 1] || '')?.[1])
  if (words.length >= 2 && year >= 1900 && year <= maxYear) return { title: words.slice(0, -1).join(' '), year }
  return { title: text, year: null }
}

/** Optimal-string-alignment distance: insertions, deletions, substitutions and swapped neighbours each cost 1. */
export const editDistance = (a, b) => {
  if (a === b) return 0
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j += 1) d[0][j] = j
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  }
  return d[a.length][b.length]
}

/** Short words must be typed right ("war" is not "was"); long ones may be off by an edit or two. */
const allowedEdits = (length) => (length <= 3 ? 0 : length <= 6 ? 1 : 2)

/** 1 for the same word, less for a near miss or a word still being typed, 0 for unrelated words. */
export const wordSimilarity = (typed, word) => {
  if (typed === word) return 1
  if (typed.length >= 2 && word.startsWith(typed)) return 0.95
  const distance = editDistance(typed, word)
  const longest = Math.max(typed.length, word.length)
  let best = distance <= allowedEdits(longest) ? 1 - distance / longest : 0
  // a word still being typed may already hold a slip; it earns less than a finished word, so a long title that merely starts alike stays out
  if (typed.length >= 5 && word.length > typed.length) {
    const typedDistance = editDistance(typed, word.slice(0, typed.length))
    if (typedDistance <= allowedEdits(typed.length)) best = Math.max(best, (1 - typedDistance / typed.length) * 0.8)
  }
  return best
}

const wordsOf = (value) => normalizeText(value).split(' ').filter(Boolean)

/** How closely a title matches what was typed, from 0 to 1. Every typed word has to find a counterpart. */
export const titleSimilarity = (typed, title) => {
  const typedWords = wordsOf(typed)
  const titleWords = wordsOf(title)
  if (!typedWords.length || !titleWords.length) return 0
  const perWord = typedWords.reduce((sum, word) => sum + Math.max(...titleWords.map((t) => wordSimilarity(word, t))), 0) / typedWords.length
  // "dhoom3" is "Dhoom 3" and "kgf" is "K.G.F: Chapter 1": the typed text may run the first words of the title together
  const typedCompact = typedWords.join('')
  let compact = 0
  for (let n = 1, joined = ''; n <= titleWords.length; n += 1) {
    joined += titleWords[n - 1]
    compact = Math.max(compact, wordSimilarity(typedCompact, joined))
  }
  return Math.max(perWord, compact)
}

/** Below this a result is a stretch for what was typed; at or above it the result is a plausible match. */
export const MATCH_FLOOR = 0.7

const VOWEL_SWAPS = { a: 'uoei', e: 'iaou', i: 'eauo', o: 'uaei', u: 'aoie' }
// Spellings that Indian titles are transliterated either way.
const SPELLINGS = [
  ['v', 'w'],
  ['w', 'v'],
  ['ph', 'f'],
  ['f', 'ph'],
  ['z', 'j'],
  ['j', 'z'],
  ['c', 'k'],
  ['k', 'c'],
  ['ee', 'i'],
  ['i', 'ee'],
  ['oo', 'u'],
  ['u', 'oo'],
  ['y', 'i'],
  ['i', 'y'],
]

/** Single-edit spellings of one word, the likeliest slips first. */
const wordVariants = (word, isLast) => {
  const out = []
  if (/^[a-z]+\d+$/.test(word)) out.push(word.replace(/(\D)(\d)/, '$1 $2'))
  if (!/^[a-z]{4,}$/.test(word)) return out

  const collapsed = word.replace(/(.)\1+/g, '$1')
  if (collapsed !== word) out.push(collapsed)
  for (const match of word.matchAll(/(.)\1+/g)) out.push(word.slice(0, match.index) + match[1] + word.slice(match.index + match[0].length))

  // TMDB matches the start of the last word, so a missing or wrong letter near its end is escaped by keeping only what comes before it.
  const prefixes = (lengths) => {
    if (isLast) for (const keep of new Set(lengths)) if (keep >= 2 && keep < word.length) out.push(word.slice(0, keep))
  }
  prefixes([word.length - 1, word.length - 2])
  for (const [from, to] of SPELLINGS) {
    const at = word.indexOf(from)
    if (at >= 0) out.push(word.slice(0, at) + to + word.slice(at + from.length))
  }
  for (let i = 0; i < word.length; i += 1) {
    for (const vowel of VOWEL_SWAPS[word[i]] || '') out.push(word.slice(0, i) + vowel + word.slice(i + 1))
  }
  // "Pathan" and "Pathaan", "Kantara" and "Kantaara": long vowels are written either way
  for (let i = 0; i < word.length; i += 1) if (VOWEL_SWAPS[word[i]] && word[i + 1] !== word[i]) out.push(word.slice(0, i + 1) + word[i] + word.slice(i + 1))
  prefixes([5, 4, 3, 2])
  for (let i = 0; i < word.length - 1; i += 1) if (word[i] !== word[i + 1]) out.push(word.slice(0, i) + word[i + 1] + word[i] + word.slice(i + 2))
  return out
}

/**
 * Other queries worth searching when the typed one finds too little: each word re-spelled in the ways
 * Indian film titles tend to vary, likeliest first, spread across the words of the query.
 */
export const fuzzyQueries = (text, limit = 30) => {
  const words = String(text || '').toLowerCase().trim().split(/\s+/).filter(Boolean)
  const lists = words.map((word, index) =>
    [...new Set(wordVariants(word, index === words.length - 1))].filter((v) => v !== word).map((v) => words.map((w, i) => (i === index ? v : w)).join(' '))
  )
  const out = new Set()
  for (let round = 0; out.size < limit && lists.some((list) => round < list.length); round += 1) {
    for (const list of lists) if (round < list.length && out.size < limit) out.add(list[round])
  }
  return [...out]
}

/**
 * Best matches first. Closeness to what was typed decides, and popularity breaks near-ties so that
 * the well-known film beats an obscure one with a similar name (but never an exact match).
 */
export const rankByMatch = (titles, typed) =>
  titles
    .map((item) => ({ item, score: titleSimilarity(typed, item.title) + Math.min(0.12, 0.05 * Math.log10(1 + (item.popularity || 0))) }))
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item)
