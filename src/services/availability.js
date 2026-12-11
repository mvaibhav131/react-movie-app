import { isUpcoming } from '../utils/dates'
import { languageLabel } from '../config/languages'
import { findCatalogTitle } from './catalog'
import { hasHindiDubEvidence } from './hindiDubs'
import { buildQueue, findPlayableSources } from './playback'
import { probeSource } from './playback/probe'
import { rankSources } from './playback/ranking'
import { parseHlsTracks } from './playback/hlsTracks'

/**
 * What can a viewer actually do with a title?
 *   playable    streams on VM Flix from a licensed / public-domain source
 *   trailer     only the trailer can be watched here
 *   upcoming    not released yet
 *   unavailable nothing to watch right now
 */

/** Best YouTube trailer: official trailers first, then teasers, newest first. */
export const pickTrailer = (videos) => {
  const youtube = (videos?.results || []).filter((v) => v.site === 'YouTube' && v.key)
  const rank = (v) => (v.type === 'Trailer' ? 2 : v.type === 'Teaser' ? 1 : 0) * 10 + (v.official ? 5 : 0)
  return [...youtube].sort((a, b) => rank(b) - rank(a) || String(b.published_at).localeCompare(String(a.published_at)))[0] || null
}

/**
 * The audio languages known for a film, the original first: the dubs that play here, plus a Hindi dub TMDB knows of.
 * `available` says whether this language plays in the app: with no playable source every option is available, because the
 * title links out and carries the choice along (`?audio=`); otherwise it needs an upload in that language.
 * Returns [] when there is only one language, because then there is nothing to choose.
 * @returns {{ lang: string, label: string, available: boolean }[]}
 */
export const audioOptions = ({ originalLanguage, sources = [], hindiDubKnown = false }) => {
  const languages = new Set()
  const add = (lang) => lang && languages.add(lang)
  add(originalLanguage)
  sources.forEach((source) => add(source.audioLanguage))
  if (hindiDubKnown) add('hi')
  if (languages.size < 2) return []
  const plays = (lang) => !sources.length || sources.some((source) => (source.audioLanguage || originalLanguage) === lang)
  return [...languages].map((lang) => ({ lang, label: languageLabel(lang), available: plays(lang) }))
}

/** Re-ranks what resolveAvailability found for a chosen audio language, so switching it needs no new lookup. */
export const applyAudio = (availability, audio) => {
  if (!availability || !audio || !availability.sources?.length) return availability
  const sources = rankSources(availability.sources, { audio })
  const lead = sources[0]
  if (lead === availability.sources[0] || lead.kind === 'hls') return { ...availability, sources }
  return { ...availability, sources, tracks: { ...availability.tracks, audio: lead.audioLanguage ? [{ lang: lead.audioLanguage, label: languageLabel(lead.audioLanguage) }] : [] } }
}

export const resolveAvailability = async ({ mediaType, id, title, year, releaseDate, videos, originalLanguage }, { signal } = {}) => {
  const upcoming = isUpcoming(releaseDate)
  const trailer = pickTrailer(videos)

  let queue = []
  let playableEpisodes = null
  let audios = []
  if (!upcoming) {
    if (mediaType === 'tv') {
      const entry = await findCatalogTitle('tv', id)
      if (entry?.episodes.length) {
        playableEpisodes = new Set(entry.episodes.map((e) => `${e.season}x${e.episode}`))
        queue = buildQueue(entry.episodes.flatMap((e) => e.sources.map((s) => ({ ...s, provider: 'catalog', license: entry.license }))))
      }
    } else {
      const [sources, hindiDubKnown] = await Promise.all([findPlayableSources({ mediaType, id, title, year }, { signal }), hasHindiDubEvidence(id)])
      queue = buildQueue(sources)
      audios = audioOptions({ originalLanguage, sources, hindiDubKnown })
    }
  }

  let tracks = { audio: [], subtitles: [], maxHeight: 0 }
  const lead = queue[0]
  if (lead?.kind === 'hls') {
    const probe = await probeSource(lead, { signal })
    if (probe.manifest) tracks = parseHlsTracks(probe.manifest)
  } else if (lead) {
    tracks = {
      audio: lead.audioLanguage ? [{ lang: lead.audioLanguage, label: languageLabel(lead.audioLanguage) }] : [],
      subtitles: (lead.subtitles || []).map((s) => ({ lang: s.lang, label: s.label })),
      maxHeight: Math.max(...queue.map((s) => s.height || 0)),
    }
  }

  const status = upcoming ? 'upcoming' : queue.length ? 'playable' : trailer ? 'trailer' : 'unavailable'
  return {
    status,
    upcoming,
    trailer,
    sources: queue,
    audios,
    playableEpisodes,
    license: queue[0]?.license || null,
    pageUrl: queue.find((s) => s.pageUrl)?.pageUrl || null,
    tracks,
    downloadable: queue.some((s) => s.downloadable),
  }
}
