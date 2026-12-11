import { WATCH_NOW_URL } from './env'

/** Routes whose first section is full-bleed artwork, so the header floats over it. */
export const isHeroRoute = (pathname) => pathname === '/' || /^\/(movie|tv)\/\d+\/?$/.test(pathname)

/** The player takes over the whole screen; app chrome is hidden there. */
export const isWatchRoute = (pathname) => pathname.startsWith('/watch/')

export const detailsPath = (mediaType, id) => `/${mediaType}/${id}`

/** A two-letter audio language code from a URL, or '' when it is missing or malformed. */
export const parseAudio = (value) => (/^[a-z]{2}$/.test(value || '') ? value : '')

/** Player URL. Series need a season and episode. `audio` asks for a dub (for example "hi") when the title has one. */
export const watchPath = (mediaType, id, { season, episode, audio } = {}) => {
  const params = new URLSearchParams()
  if (season != null) params.set('season', season)
  if (episode != null) params.set('episode', episode)
  if (audio) params.set('audio', audio)
  const query = params.toString()
  return `/watch/${mediaType}/${id}${query ? `?${query}` : ''}`
}

/**
 * Link for the "Watch Now" button on titles that don't play inside this app. It points at the player on the site in
 * WATCH_NOW_URL. When this app is served from that same site there is nowhere else to go, so `url` is null.
 */
export const watchNowUrl = (mediaType, id, { base = WATCH_NOW_URL, origin = typeof window === 'undefined' ? '' : window.location.origin, audio } = {}) => {
  if (mediaType !== 'movie' && mediaType !== 'tv') return null
  try {
    if (new URL(base).origin === origin) return null
  } catch {
    return null
  }
  return `${base}/watch/${mediaType}/${id}${audio ? `?audio=${audio}` : ''}`
}
