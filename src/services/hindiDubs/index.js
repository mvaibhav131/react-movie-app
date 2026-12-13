import { HINDI_DUBS_URL } from '../../config/env'
import { validDate } from '../../utils/dates'
import { fetchWithTimeout } from '../../utils/http'
import { listHindiDubbed } from '../freeMovies'
import { normalizeTitle } from '../normalize'
import { HINDI_DUB_LANGUAGES } from './evidence'

/**
 * South Indian and English films with a Hindi dub, in two groups that the Hindi dub tabs show apart:
 *   'free'   official YouTube uploads titled as a Hindi dub. They play here in Hindi (services/freeMovies).
 *   'other'  films TMDB shows evidence of a Hindi dub for (built by scripts/buildHindiDubs.mjs). They don't play here.
 * TMDB has no "dubbed" flag, so the second group is precise but incomplete (see ./evidence.js).
 *
 * @typedef {'yt' | 'rel' | 'tr'} DubEvidence  yt: official YouTube upload, rel: TMDB lists a Hindi release, tr: TMDB has a Hindi translation
 *
 * @typedef {Object} HindiDub
 * @property {number} id             TMDB id
 * @property {string} title
 * @property {string} posterPath
 * @property {string} releaseDate    YYYY-MM-DD
 * @property {string} language       original language
 * @property {number} rating
 * @property {number} voteCount
 * @property {number[]} genreIds
 * @property {DubEvidence} evidence
 */

const RETRY_AFTER_MS = 30_000
const EMPTY_INDEX = { generatedAt: '', movies: [], yt: [] }
const integers = (value) => (Array.isArray(value) ? value.filter(Number.isInteger) : [])

/** @returns {{ generatedAt: string, movies: HindiDub[], yt: { id: number, voteCount: number, genreIds: number[] }[] }} */
export const sanitizeHindiDubIndex = (raw) => {
  const movies = (Array.isArray(raw?.movies) ? raw.movies : [])
    .filter((m) => Number.isInteger(m?.id) && typeof m.t === 'string' && m.t && typeof m.p === 'string' && validDate(m.d) && (m.e === 'rel' || m.e === 'tr'))
    .map((m) => ({
      id: m.id,
      title: m.t,
      posterPath: m.p,
      releaseDate: validDate(m.d),
      language: String(m.l || ''),
      rating: Number(m.r) || 0,
      voteCount: Number(m.v) || 0,
      genreIds: integers(m.g),
      evidence: m.e,
    }))
  const yt = (Array.isArray(raw?.yt) ? raw.yt : []).filter((m) => Number.isInteger(m?.id)).map((m) => ({ id: m.id, voteCount: Number(m.v) || 0, genreIds: integers(m.g) }))
  return { generatedAt: validDate(raw?.generatedAt) || '', movies, yt }
}

let cache = null
let failedAt = 0

export const loadHindiDubs = async ({ force = false } = {}) => {
  if (cache && !force) return cache
  if (!force && failedAt && Date.now() - failedAt < RETRY_AFTER_MS) return EMPTY_INDEX
  cache = fetchWithTimeout(HINDI_DUBS_URL, { cache: 'no-cache' })
    .then((res) => {
      if (!res.ok) throw new Error(`Hindi dub index request failed (${res.status})`)
      return res.json()
    })
    .then(sanitizeHindiDubIndex)
    .catch(() => {
      cache = null
      failedAt = Date.now()
      return EMPTY_INDEX
    })
  return cache
}

const COMPARE = {
  latest: (a, b) => b.releaseDate.localeCompare(a.releaseDate) || b.voteCount - a.voteCount || a.id - b.id,
  popular: (a, b) => b.voteCount - a.voteCount || b.rating - a.rating || b.releaseDate.localeCompare(a.releaseDate) || a.id - b.id,
}

const SOURCE_FILTERS = {
  all: () => true,
  free: (m) => m.evidence === 'yt',
  other: (m) => m.evidence !== 'yt',
}

/**
 * Merges the Hindi-dub index with the official YouTube dubs (`free`, from listHindiDubbed), once per TMDB id. YouTube wins
 * because those play here; votes and genres come from this index. Returns Titles (see normalizeTitle) tagged with `hindiDub`
 * (the evidence). `source` picks a group: 'free' (plays here), 'other' (TMDB evidence only) or 'all'.
 */
export const selectHindiDubs = ({ index, free = [], languages = [], query = '', genres = [], source = 'all', sort = 'latest' }) => {
  const codes = languages.length ? languages : HINDI_DUB_LANGUAGES
  const needle = query.trim().toLowerCase()
  const inGroup = SOURCE_FILTERS[source] || SOURCE_FILTERS.all
  const extras = new Map([...index.yt, ...index.movies].map((m) => [m.id, m]))
  const merged = new Map(index.movies.map((m) => [m.id, m]))
  free.forEach((f) => {
    const { voteCount = 0, genreIds = [] } = extras.get(f.id) || {}
    merged.set(f.id, { id: f.id, title: f.title, posterPath: f.posterPath, releaseDate: f.releaseDate, language: f.language, rating: f.rating, voteCount, genreIds, evidence: 'yt' })
  })
  return [...merged.values()]
    .filter((m) => codes.includes(m.language) && inGroup(m) && (!needle || m.title.toLowerCase().includes(needle)) && (!genres.length || m.genreIds.some((g) => genres.includes(g))))
    .sort(COMPARE[sort] || COMPARE.latest)
    .map((m) => ({
      ...normalizeTitle({ id: m.id, title: m.title, poster_path: m.posterPath, release_date: m.releaseDate, vote_average: m.rating, vote_count: m.voteCount, original_language: m.language, genre_ids: m.genreIds }, 'movie'),
      hindiDub: m.evidence,
    }))
}

/**
 * Films with a Hindi dub. `languages` limits the original language (default: Tamil, Telugu, Kannada, Malayalam),
 * `genres` matches any of the TMDB genre ids, `source` is 'free', 'other' or 'all', and `sort` is 'latest' or 'popular'.
 */
export const listHindiDubbedTitles = async ({ languages = [], ...options } = {}) => {
  const [index, free] = await Promise.all([loadHindiDubs(), listHindiDubbed({ languages })])
  return selectHindiDubs({ index, free, languages, ...options })
}

/** Whether TMDB shows evidence of a Hindi dub for this film (see ./evidence.js). Official YouTube dubs are found through the playable sources instead. */
export const hasHindiDubEvidence = async (tmdbId) => {
  const id = Number(tmdbId)
  return (await loadHindiDubs()).movies.some((m) => m.id === id)
}
