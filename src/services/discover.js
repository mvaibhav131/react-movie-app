import { fetchData, isAbortError } from '../utils/api'
import { todayISO, addDaysISO, addYearsISO } from '../utils/dates'
import { IN_OTT_PROVIDERS } from '../config/languages'
import { normalizeList, sortTitles, dedupeTitles } from './normalize'
import { MATCH_FLOOR, fuzzyQueries, parseSearchQuery, rankByMatch, titleSimilarity } from './searchQuery'

export const SORT_OPTIONS = [
  { value: 'latest', label: 'Latest' },
  { value: 'popularity', label: 'Popularity' },
  { value: 'rating', label: 'Rating' },
  { value: 'year_desc', label: 'Release year (newest)' },
  { value: 'year_asc', label: 'Release year (oldest)' },
]

const SORT_PARAM = {
  movie: {
    latest: 'primary_release_date.desc',
    popularity: 'popularity.desc',
    rating: 'vote_average.desc',
    year_desc: 'primary_release_date.desc',
    year_asc: 'primary_release_date.asc',
  },
  tv: {
    latest: 'first_air_date.desc',
    popularity: 'popularity.desc',
    rating: 'vote_average.desc',
    year_desc: 'first_air_date.desc',
    year_asc: 'first_air_date.asc',
  },
}

const SMALL_CATALOGUE = new Set(['mr', 'bh'])
const MID_CATALOGUE = new Set(['ta', 'te', 'kn', 'ml', 'bn', 'pa', 'gu'])

/** Rating sorts need a vote floor or 10/10 titles with a single vote dominate. */
const minVotesFor = (sort, language) => {
  if (sort !== 'rating') return 1
  if (SMALL_CATALOGUE.has(language)) return 10
  if (MID_CATALOGUE.has(language)) return 50
  return 300
}

/**
 * Builds /discover query params. Every list excludes unreleased titles unless `upcoming` is set,
 * so "Latest" never mixes in future-dated entries.
 */
export const buildDiscoverParams = ({
  mediaType = 'movie',
  language,
  genres = [],
  year,
  sort = 'popularity',
  page = 1,
  upcoming = false,
  ott = false,
  since,
  until,
  minVotes,
  releaseType,
  originCountry,
  today = todayISO(),
} = {}) => {
  const dateField = mediaType === 'movie' ? 'primary_release_date' : 'first_air_date'
  const params = {
    include_adult: false,
    include_video: false,
    page,
    sort_by: SORT_PARAM[mediaType][sort] || SORT_PARAM[mediaType].popularity,
    with_original_language: language,
    with_origin_country: originCountry,
    with_genres: genres.length ? genres.join('|') : undefined,
    'vote_count.gte': upcoming ? undefined : minVotes ?? minVotesFor(sort, language),
  }

  if (upcoming) {
    params[`${dateField}.gte`] = addDaysISO(today, 1)
    if (until) params[`${dateField}.lte`] = until
    // Popular upcoming titles are the useful ones; date order is applied locally afterwards.
    params.sort_by = sort === 'latest' || sort === 'year_asc' ? `${dateField}.asc` : 'popularity.desc'
    if (mediaType === 'movie') params.with_release_type = releaseType || '2|3'
  } else {
    params[`${dateField}.lte`] = until && until < today ? until : today
    if (since) params[`${dateField}.gte`] = since
    if (mediaType === 'movie') {
      params['with_runtime.gte'] = 60
      if (releaseType) params.with_release_type = releaseType
    }
  }

  if (year) {
    if (mediaType === 'movie') params.primary_release_year = year
    else params.first_air_date_year = year
  }

  if (ott) {
    params.watch_region = 'IN'
    params.with_watch_providers = IN_OTT_PROVIDERS.join('|')
    params.with_watch_monetization_types = 'flatrate'
    if (mediaType === 'tv') {
      params.with_type = '4|2'
      params.without_genres = '10767,10763'
    }
  }
  return params
}

/**
 * @param {Parameters<typeof buildDiscoverParams>[0]} options
 * @param {{ signal?: AbortSignal }} [fetchOptions]
 * @returns {Promise<{ results: import('./normalize').Title[], page: number, totalPages: number, totalResults: number }>}
 */
export const discoverTitles = async (options = {}, fetchOptions = {}) => {
  const mediaType = options.mediaType || 'movie'
  const today = options.today || todayISO()
  const params = buildDiscoverParams({ ...options, mediaType, today })
  const data = await fetchData(`/discover/${mediaType}`, params, fetchOptions)
  const upcoming = !!options.upcoming
  const results = normalizeList(data.results, mediaType, { releasedBy: upcoming ? null : today })
  const sort = upcoming ? 'year_asc' : options.sort || 'popularity'
  return {
    results: sortTitles(results, sort),
    page: data.page || 1,
    totalPages: Math.min(data.total_pages || 1, 500),
    totalResults: data.total_results || 0,
  }
}

/** Generic wrapper for TMDB list endpoints (/trending, /movie/top_rated, /tv/popular ...). */
export const fetchList = async (path, params = {}, fetchOptions = {}, fallbackType) => {
  const data = await fetchData(path, params, fetchOptions)
  return {
    results: normalizeList(data.results, fallbackType),
    page: data.page || 1,
    totalPages: Math.min(data.total_pages || 1, 500),
    totalResults: data.total_results || 0,
  }
}

const YEAR_PARAM = { movie: 'primary_release_year', tv: 'first_air_date_year' }
/** Typed text with fewer than this many near-exact matches also gets its likely misspellings searched. */
const ENOUGH_CLOSE_MATCHES = 3
const CLOSE_MATCH = 0.9
const FUZZY_VARIANTS = 14

/**
 * One TMDB search. A year limits movies to that release year and shows to that first-air year; multi search
 * has no year filter, so both kinds are searched and merged.
 */
const searchOnce = async (text, { year, page, mediaType, signal }) => {
  const base = { query: text, page, include_adult: false }
  if (!year) {
    const data = await fetchData(`/search/${mediaType}`, base, { signal })
    return {
      list: normalizeList(data.results, mediaType === 'multi' ? undefined : mediaType, { requirePoster: false }),
      page: data.page || 1,
      totalPages: data.total_pages || 0,
      totalResults: data.total_results || 0,
    }
  }
  const kinds = mediaType === 'multi' ? ['movie', 'tv'] : [mediaType]
  const pages = await Promise.all(
    kinds.map((kind) =>
      fetchData(`/search/${kind}`, { ...base, [YEAR_PARAM[kind]]: year }, { signal }).catch((error) => {
        // a kind that has run out of pages just has nothing more to add
        if (page === 1 || isAbortError(error)) throw error
        return null
      })
    )
  )
  const rows = pages.flatMap((data, i) => (data?.results || []).map((row) => ({ ...row, media_type: kinds[i] })))
  return {
    list: sortTitles(normalizeList(rows, undefined, { requirePoster: false }).filter((t) => t.year === year), 'popularity'),
    page,
    totalPages: Math.max(0, ...pages.map((data) => data?.total_pages || 0)),
    totalResults: pages.reduce((sum, data) => sum + (data?.total_results || 0), 0),
  }
}

/**
 * Search that forgives spelling and understands a year ("ghatak 2025" only lists 2025 releases).
 * TMDB itself only finds exact words, so when the typed text has too few close matches the likely
 * misspellings of it are searched as well, and everything is ranked by closeness to what was typed.
 * A year that matches nothing is retried as part of the title, in case the number belongs to the name.
 */
export const searchTitles = async (query, { page = 1, mediaType = 'multi', signal, fuzzy = true } = {}) => {
  const raw = query.trim()
  if (!raw) return { results: [], page: 1, totalPages: 0, totalResults: 0, fuzzy: false }
  const { title, year } = parseSearchQuery(raw)
  const options = { year, page, mediaType, signal }

  let found = await searchOnce(title, options)
  if (!found.list.length && year && page === 1) found = await searchOnce(raw, { ...options, year: null })
  let { list } = found
  let corrected = false

  const closeMatches = () => list.filter((t) => titleSimilarity(title, t.title) >= CLOSE_MATCH).length
  if (fuzzy && page === 1 && title.length >= 4 && closeMatches() < ENOUGH_CLOSE_MATCHES) {
    const lists = await Promise.all(
      fuzzyQueries(title, FUZZY_VARIANTS).map((variant) =>
        searchOnce(variant, options).then(
          (res) => res.list,
          (error) => {
            if (isAbortError(error)) throw error
            return []
          }
        )
      )
    )
    const close = lists.flat().filter((t) => titleSimilarity(title, t.title) >= MATCH_FLOOR)
    if (close.length) {
      list = rankByMatch(dedupeTitles([...list, ...close]), title)
      corrected = true
    }
  }

  return { results: list, page: found.page, totalPages: Math.max(found.totalPages, list.length ? 1 : 0), totalResults: Math.max(found.totalResults, list.length), fuzzy: corrected }
}

/**
 * TMDB search cannot filter by language, so scan a few result pages and keep titles whose
 * original language matches (`language` is one code or a list of codes). Stops early once `limit` matches are found.
 */
export const searchWithinLanguage = async (query, language, { mediaType = 'movie', limit = 24, maxPages = 4, signal } = {}) => {
  const wanted = [].concat(language)
  const matches = []
  let totalPages = 1
  for (let page = 1; page <= Math.min(maxPages, totalPages) && matches.length < limit; page += 1) {
    const res = await searchTitles(query, { page, mediaType, signal })
    totalPages = res.totalPages
    matches.push(...res.results.filter((item) => wanted.includes(item.language)))
    if (!res.results.length) break
  }
  return dedupeTitles(matches)
}

/** Windows used by "Latest" rails that want recent but not obscure titles. */
export const recentWindow = (days) => addDaysISO(todayISO(), -days)
export const yearsAgo = (years) => addYearsISO(todayISO(), -years)
