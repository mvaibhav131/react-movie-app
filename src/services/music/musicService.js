import { YOUTUBE_API_KEY } from '../../config/env'
import { channelsFor } from '../../config/music'
import { local } from '../../utils/storage'
import { fetchWithTimeout } from '../../utils/http'

/**
 * @typedef {Object} Track
 * @property {string} id            YouTube video id
 * @property {string} title         cleaned song title
 * @property {string} artist        best guess from the title, else the channel
 * @property {string} channel       label channel name
 * @property {string} channelId
 * @property {string[]} languages
 * @property {boolean} devotional
 * @property {string} publishedAt   ISO
 * @property {number} views
 * @property {number} duration      seconds
 * @property {string} thumbnail
 */

const API = 'https://www.googleapis.com/youtube/v3'
const CACHE_PREFIX = 'vmflix:music:v2:'
const LEGACY_CACHE_PREFIX = 'vmflix:music:v1:'
const CACHE_TTL_MS = 6 * 60 * 60 * 1000
// Older data is still shown instantly while it refreshes in the background (and when the daily quota is gone).
const STALE_OK_MS = 7 * 24 * 60 * 60 * 1000
// A shelf waits for its slowest label only this long once at least one label has answered.
const SOFT_DEADLINE_MS = 2500
const MIN_SECONDS = 90
const MAX_SECONDS = 15 * 60
const UPLOADS_PER_CHANNEL = 30
const NOT_A_SONG = /\b(teaser|trailer|promo|making|behind the scenes|reaction|jukebox|nonstop|mashup|status|shorts?|interview|bts|audio launch|press)\b/i

export const musicConfigured = () => !!YOUTUBE_API_KEY

/** Compact copy of a track for storage (favourites, recents, playlists). */
export const toStoredTrack = (t) => ({ id: t.id, title: t.title, artist: t.artist, channel: t.channel, thumbnail: t.thumbnail, duration: t.duration })

export class MusicError extends Error {
  constructor(message, code = 'MUSIC_ERROR') {
    super(message)
    this.name = 'MusicError'
    this.code = code
  }
}

/** "PT4M12S" -> 252 */
export const parseDuration = (iso) => {
  const match = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || '')
  if (!match) return 0
  const [d, h, m, s] = match.slice(1).map((part) => Number(part) || 0)
  return d * 86400 + h * 3600 + m * 60 + s
}

// Bracketed tags such as "(Full Video)", "[Official Music Video]" or "(Lyrical)".
const TAGS = /[([][^)\]]*\b(video|lyric|lyrical|lyrics|audio|official|song|full|hd|4k)\b[^)\]]*[)\]]/gi
// Unbracketed boilerplate. Standalone words like "Song" are left alone because they are often part of the title.
const PHRASES = /\b(full video song|video song|official (music )?video|lyrical video|lyric video|audio song|full song|official audio)\b/gi
const QUALITY = /\b(4k|8k|uhd|1080p|hd)\b/gi
const CREDIT_PREFIX = /^(from|movie|film|album|ft\.?|feat\.?)[:\s]+/i

/**
 * Splits typical label titles such as "Tum Hi Ho (Full Video) | Aashiqui 2 | Arijit Singh | Mithoon".
 * The first segment is the song; up to two following segments (usually the film and the singer) become the artist line.
 */
export const parseTitle = (rawTitle, channelName) => {
  const parts = String(rawTitle || '')
    .replace(TAGS, ' ')
    .split(/\s*[|\u2022]\s*|\s+-\s+/)
    .map((p) => p.replace(PHRASES, ' ').replace(QUALITY, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  const title = parts[0] || String(rawTitle || '').trim()
  const credits = parts
    .slice(1)
    .map((p) => p.replace(CREDIT_PREFIX, '').trim())
    .filter((p) => p && p.length < 60)
    .slice(0, 2)
  return { title, artist: credits.join(' · ') || channelName }
}

const LANGUAGE_BY_CODE = { hi: 'hindi', mr: 'marathi', ta: 'tamil', te: 'telugu', kn: 'kannada', ml: 'malayalam', pa: 'punjabi' }
const LANGUAGE_WORD = { hindi: /\bhindi\b/i, marathi: /\bmarathi\b/i, tamil: /\btamil\b/i, telugu: /\btelugu\b/i, kannada: /\bkannada\b/i, malayalam: /\bmalayalam\b/i, punjabi: /\bpunjabi\b/i }
const LANGUAGE_SCRIPT = { tamil: /[\u0B80-\u0BFF]/, telugu: /[\u0C00-\u0C7F]/, kannada: /[\u0C80-\u0CFF]/, malayalam: /[\u0D00-\u0D7F]/, punjabi: /[\u0A00-\u0A7F]/ }

const languageScore = (text, language) => (LANGUAGE_WORD[language]?.test(text) ? 1 : 0) + (LANGUAGE_SCRIPT[language]?.test(text) ? 1 : 0)

/**
 * Several labels (Sony Music South, Zee Music South, Lahari) publish in more than one language, so the channel alone
 * cannot say which language a song is in. Uses the video's declared language first, then the language name or script
 * in its title, tags and the start of its description. Returns '' when it cannot tell, so the song is not shown under
 * the wrong language.
 */
export const detectLanguage = (snippet = {}, candidates = []) => {
  const declared = LANGUAGE_BY_CODE[String(snippet.defaultAudioLanguage || snippet.defaultLanguage || '').slice(0, 2).toLowerCase()]
  if (declared && candidates.includes(declared)) return declared
  const title = snippet.title || ''
  const tags = (snippet.tags || []).join(' ')
  const intro = String(snippet.description || '').slice(0, 300)
  let best = ''
  let bestScore = 0
  let tied = false
  candidates.forEach((language) => {
    const score = 3 * languageScore(title, language) + 2 * languageScore(tags, language) + languageScore(intro, language)
    if (score > bestScore) {
      best = language
      bestScore = score
      tied = false
    } else if (score === bestScore && score > 0) {
      tied = true
    }
  })
  return tied ? '' : best
}

const pickThumb = (id) => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/mqdefault.jpg`

export const normalizeTrack = (item, details, channel) => {
  const id = item.contentDetails?.videoId || item.snippet?.resourceId?.videoId
  const { title, artist } = parseTitle(item.snippet?.title, channel.name)
  const languages =
    channel.languages.length > 1
      ? [detectLanguage({ ...details?.snippet, title: item.snippet?.title || details?.snippet?.title }, channel.languages)].filter(Boolean)
      : channel.languages
  return {
    id,
    title,
    artist,
    channel: channel.name,
    channelId: channel.channelId,
    languages,
    devotional: !!channel.devotional,
    publishedAt: item.contentDetails?.videoPublishedAt || item.snippet?.publishedAt || '',
    views: Number(details?.statistics?.viewCount) || 0,
    duration: parseDuration(details?.contentDetails?.duration),
    thumbnail: pickThumb(id),
  }
}

const call = async (path, params, signal) => {
  const url = new URL(`${API}/${path}`)
  Object.entries({ ...params, key: YOUTUBE_API_KEY }).forEach(([k, v]) => url.searchParams.set(k, v))
  let res
  try {
    res = await fetchWithTimeout(url, { signal })
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    throw new MusicError('Couldn’t reach YouTube. Check your connection.', 'NETWORK')
  }
  if (res.ok) return res.json()
  const body = await res.json().catch(() => ({}))
  const reason = body?.error?.errors?.[0]?.reason
  if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded' || reason === 'rateLimitExceeded') {
    throw new MusicError('Today’s YouTube request quota has been used up. Music will be back tomorrow.', 'QUOTA')
  }
  if (res.status === 400 || res.status === 403) throw new MusicError('The YouTube API key was rejected. Check VITE_YOUTUBE_API_KEY and its referrer restrictions.', 'BAD_KEY')
  throw new MusicError(`YouTube request failed (${res.status}).`, 'HTTP')
}

/** Lets one caller stop waiting on a request that other callers (and the cache) still share. */
const abortable = (promise, signal) => {
  if (!signal) return promise
  return new Promise((resolve, reject) => {
    const abort = () => reject(new DOMException('Aborted', 'AbortError'))
    if (signal.aborted) {
      abort()
      return
    }
    signal.addEventListener('abort', abort, { once: true })
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort))
  })
}

// Parsed copies of the localStorage cache, so a page with many shelves does not re-parse the same JSON.
const entries = new Map()
const inflight = new Map()

const readCache = (key) => {
  if (!entries.has(key)) entries.set(key, local.read(key))
  return entries.get(key)
}

const writeCache = (key, tracks) => {
  const entry = { at: Date.now(), tracks }
  entries.set(key, entry)
  local.write(key, entry)
}

const purgeLegacyCache = () => {
  try {
    Object.keys(window.localStorage)
      .filter((key) => key.startsWith(LEGACY_CACHE_PREFIX))
      .forEach((key) => window.localStorage.removeItem(key))
  } catch {
    /* storage unavailable */
  }
}
purgeLegacyCache()

const UPLOAD_FIELDS = 'items(snippet(title,publishedAt,resourceId(videoId)),contentDetails(videoId,videoPublishedAt))'
const VIDEO_FIELDS = 'items(id,snippet(title,description,tags,defaultLanguage,defaultAudioLanguage),contentDetails(duration),statistics(viewCount),status(embeddable,privacyStatus))'

/** Fetches a label's newest uploads and caches them. Shared by every caller; no caller's abort can cancel it. */
const refreshChannel = (channel) => {
  const key = CACHE_PREFIX + channel.channelId
  if (inflight.has(key)) return inflight.get(key)

  const task = (async () => {
    const uploads = await call('playlistItems', { part: 'snippet,contentDetails', playlistId: channel.playlistId, maxResults: UPLOADS_PER_CHANNEL, fields: UPLOAD_FIELDS })
    const items = (uploads.items || []).filter((i) => i.contentDetails?.videoId && i.snippet?.title && i.snippet.title !== 'Private video' && i.snippet.title !== 'Deleted video')
    if (!items.length) return []
    const details = await call('videos', { part: 'snippet,contentDetails,statistics,status', id: items.map((i) => i.contentDetails.videoId).join(','), fields: VIDEO_FIELDS })
    const byId = new Map((details.items || []).map((d) => [d.id, d]))
    const tracks = items
      .map((item) => ({ item, detail: byId.get(item.contentDetails.videoId) }))
      .filter(({ detail }) => detail?.status?.embeddable && detail.status.privacyStatus === 'public')
      .map(({ item, detail }) => normalizeTrack(item, detail, channel))
      .filter((t) => t.duration >= MIN_SECONDS && t.duration <= MAX_SECONDS && !NOT_A_SONG.test(t.title))
    writeCache(key, tracks)
    return tracks
  })().finally(() => inflight.delete(key))

  inflight.set(key, task)
  return task
}

/**
 * Latest uploads from one label, filtered to embeddable full-length songs. Fresh for six hours; older copies are
 * returned immediately and refreshed in the background, so repeat visits never wait on the network.
 */
export const loadChannelTracks = (channel, { signal } = {}) => {
  const hit = readCache(CACHE_PREFIX + channel.channelId)
  const age = hit ? Date.now() - hit.at : Infinity
  if (age < CACHE_TTL_MS) return Promise.resolve(hit.tracks)
  if (age < STALE_OK_MS) {
    refreshChannel(channel).catch(() => {})
    return Promise.resolve(hit.tracks)
  }
  return abortable(refreshChannel(channel), signal)
}

/**
 * Loads several labels at once. Resolves when all have answered, or after a short deadline once any has, so a single
 * slow label never holds a whole shelf back. Rejects only when nothing loaded and something failed.
 */
const loadMany = (channels, signal) =>
  new Promise((resolve, reject) => {
    const tracks = []
    const errors = []
    let pending = channels.length
    let expired = false
    let finished = false
    let timer = null
    const finish = () => {
      if (finished) return
      finished = true
      clearTimeout(timer)
      if (!tracks.length && errors.length) reject(errors[0])
      else resolve(tracks)
    }
    if (!pending) {
      finish()
      return
    }
    timer = setTimeout(() => {
      expired = true
      if (tracks.length) finish()
    }, SOFT_DEADLINE_MS)
    channels.forEach((channel) => {
      loadChannelTracks(channel, { signal })
        .then((list) => {
          tracks.push(...list)
          if (expired) finish()
        })
        .catch((error) => errors.push(error))
        .finally(() => {
          pending -= 1
          if (!pending) finish()
        })
    })
  })

/** Starts loading the default shelves in the background (for example when the Music link is hovered). */
let warmed = false
export const warmMusic = () => {
  if (warmed || !musicConfigured()) return
  warmed = true
  loadMany(channelsFor({ languages: ['hindi'], exclude: 'devotional' })).catch(() => {
    warmed = false
  })
}

const DAY = 24 * 3600 * 1000

const sorters = {
  latest: (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt),
  views: (a, b) => b.views - a.views,
  trending: (a, b) => b.views / Math.max(1, (Date.now() - Date.parse(b.publishedAt)) / DAY + 2) - a.views / Math.max(1, (Date.now() - Date.parse(a.publishedAt)) / DAY + 2),
}

/** Applies a category's ordering / keyword rules to loaded tracks. */
export const shapeCategory = (category, tracks, limit = category.limit || 24) => {
  const seen = new Set()
  const unique = tracks.filter((t) => !seen.has(t.id) && seen.add(t.id))
  const matched = category.match ? unique.filter((t) => (category.matchOrDevotional && t.devotional) || category.match.test(`${t.title} ${t.artist}`)) : unique
  const windowed = category.sort === 'trending' ? matched.filter((t) => Date.now() - Date.parse(t.publishedAt) < 45 * DAY) : matched
  return [...windowed].sort(sorters[category.sort] || sorters.latest).slice(0, limit)
}

const inLanguage = (tracks, wanted) => (wanted ? tracks.filter((t) => t.languages.some((l) => wanted.includes(l))) : tracks)

/** Loads every channel that feeds the category (optionally narrowed to a language) and shapes the result. */
export const loadCategory = async (category, { language, signal, limit } = {}) => {
  const tracks = await loadMany(channelsFor(category, language), signal)
  return shapeCategory(category, inLanguage(tracks, language ? [language] : category.languages), limit)
}

/* ── Search (YouTube search costs 100 quota units, so it is cached and deliberately rationed) ── */

const SEARCH_TTL_MS = 30 * 60 * 1000
const SEARCH_BUDGET_KEY = 'vmflix:music:search-budget'
const SEARCHES_PER_DAY = 40

const spendSearch = () => {
  const today = new Date().toISOString().slice(0, 10)
  const budget = local.read(SEARCH_BUDGET_KEY, { day: today, used: 0 })
  const state = budget.day === today ? budget : { day: today, used: 0 }
  if (state.used >= SEARCHES_PER_DAY) return false
  local.write(SEARCH_BUDGET_KEY, { ...state, used: state.used + 1 })
  return true
}

export const searchMusic = async (query, { language, signal } = {}) => {
  const q = query.trim()
  if (q.length < 3) return []
  const cacheKey = `${CACHE_PREFIX}search:${language || 'all'}:${q.toLowerCase()}`
  const hit = local.read(cacheKey)
  if (hit && Date.now() - hit.at < SEARCH_TTL_MS) return hit.tracks

  // Free, quota-friendly path first: filter what is already loaded from the label channels.
  const loaded = await Promise.all(channelsFor({}, language).map((c) => loadChannelTracks(c, { signal }).catch(() => [])))
  const needle = q.toLowerCase()
  const matches = loaded.flat().filter((t) => (!language || t.languages.includes(language)) && `${t.title} ${t.artist} ${t.channel}`.toLowerCase().includes(needle))
  if (matches.length >= 6) return shapeCategory({ sort: 'views' }, matches, 30)

  if (!spendSearch()) return shapeCategory({ sort: 'views' }, matches, 30)
  const data = await call(
    'search',
    { part: 'snippet', type: 'video', videoCategoryId: '10', videoEmbeddable: 'true', maxResults: 20, regionCode: 'IN', q: language ? `${q} ${language} song` : `${q} song` },
    signal
  )
  const ids = (data.items || []).map((i) => i.id?.videoId).filter(Boolean)
  if (!ids.length) return shapeCategory({ sort: 'views' }, matches, 30)
  const details = await call('videos', { part: 'contentDetails,statistics,status', id: ids.join(',') }, signal)
  const byId = new Map((details.items || []).map((d) => [d.id, d]))
  const results = (data.items || [])
    .map((item) => ({ item, detail: byId.get(item.id?.videoId) }))
    .filter(({ detail }) => detail?.status?.embeddable)
    .map(({ item, detail }) =>
      normalizeTrack({ contentDetails: { videoId: item.id.videoId, videoPublishedAt: item.snippet.publishedAt }, snippet: item.snippet }, detail, {
        name: item.snippet.channelTitle,
        channelId: item.snippet.channelId,
        languages: language ? [language] : [],
      })
    )
    .filter((t) => t.duration >= 60 && t.duration <= MAX_SECONDS)
  const merged = shapeCategory({ sort: 'views' }, [...matches, ...results], 30)
  local.write(cacheKey, { at: Date.now(), tracks: merged })
  return merged
}
