/**
 * Decides whether a South Indian or English film is known to have a Hindi dub. TMDB has no "dubbed" flag, so this looks for
 * evidence in `/movie/{id}?append_to_response=release_dates,translations`. It favours precision over recall:
 * a missing dub is better than a wrong one. Shared by scripts/buildHindiDubs.mjs and the tests; keep it dependency-free.
 *
 *   'rel'  TMDB lists a release in Hindi (any country). Precise, but incomplete (almost never filled in for English films).
 *   'tr'   TMDB has a Hindi translation with a title. Better recall, but old classics also get one, so it also
 *          needs a release year and a vote count that make a mislabelled film unlikely. For English films a Hindi
 *          title is nearly universal (it is usually only a transliteration), so those also need a release in India
 *          and more votes, with a lower bar for the last two years because new films haven't collected many yet.
 *
 * Films with an official Hindi-dub upload on YouTube ('yt') come from public/free-movies.json instead.
 */

export const HINDI_DUB_LANGUAGES = ['ta', 'te', 'kn', 'ml']
// Every language that can have a dub in the index: the South Indian ones plus English (Hollywood).
export const DUB_LANGUAGES = [...HINDI_DUB_LANGUAGES, 'en']
export const MIN_RUNTIME_MINUTES = 60

const TRANSLATION_RULES = {
  default: { minYear: 2005, minVotes: 100 },
  en: { minYear: 2005, minVotes: 1000, recentVotes: 100, recentDays: 730, needsIndiaRelease: true },
}
export const translationRule = (language) => TRANSLATION_RULES[language] || TRANSLATION_RULES.default

const DATE = /^\d{4}-\d{2}-\d{2}$/
const DAY_MS = 86_400_000
const isHindi = (entry) => entry?.iso_639_1 === 'hi'
const list = (value) => (Array.isArray(value) ? value : [])

/** YYYY-MM-DD, `days` before `today`. */
export const daysBefore = (today, days) => new Date(Date.parse(today) - days * DAY_MS).toISOString().slice(0, 10)

export const hasHindiRelease = (releaseDates) => list(releaseDates?.results).some((country) => list(country?.release_dates).some(isHindi))

export const hasIndiaRelease = (releaseDates) => list(releaseDates?.results).some((country) => country?.iso_3166_1 === 'IN' && list(country.release_dates).length > 0)

export const hasHindiTitle = (translations) => list(translations?.translations).some((t) => isHindi(t) && typeof t.data?.title === 'string' && t.data.title.trim() !== '')

const translationIsStrongEnough = (movie, date, today) => {
  const rule = translationRule(movie.original_language)
  const votes = Number(movie.vote_count) || 0
  const recent = rule.recentDays && date >= daysBefore(today, rule.recentDays)
  if (Number(date.slice(0, 4)) < rule.minYear || votes < (recent ? rule.recentVotes : rule.minVotes)) return false
  return !rule.needsIndiaRelease || hasIndiaRelease(movie.release_dates)
}

/** @returns {'rel' | 'tr' | null} null when the film isn't eligible or has no evidence of a Hindi dub */
export const hindiDubEvidence = (movie, today = new Date().toISOString().slice(0, 10)) => {
  if (!movie || !DUB_LANGUAGES.includes(movie.original_language) || movie.adult === true) return null
  const date = typeof movie.release_date === 'string' && DATE.test(movie.release_date) ? movie.release_date : ''
  if (!date || date > today) return null
  // Runtime 0 or null means TMDB doesn't know it yet.
  if (movie.runtime > 0 && movie.runtime < MIN_RUNTIME_MINUTES) return null
  if (hasHindiRelease(movie.release_dates)) return 'rel'
  return translationIsStrongEnough(movie, date, today) && hasHindiTitle(movie.translations) ? 'tr' : null
}

/** The compact record stored in public/hindi-dubbed.json, or null when the film has no evidence or no poster. */
export const hindiDubEntry = (movie, today) => {
  const e = hindiDubEvidence(movie, today)
  if (!e || !Number.isInteger(movie.id) || !movie.title || !movie.poster_path) return null
  return {
    id: movie.id,
    t: movie.title,
    p: movie.poster_path,
    d: movie.release_date,
    l: movie.original_language,
    r: Math.round((Number(movie.vote_average) || 0) * 10) / 10,
    v: Number(movie.vote_count) || 0,
    g: list(movie.genres).map((g) => g?.id).filter(Number.isInteger),
    e,
  }
}
