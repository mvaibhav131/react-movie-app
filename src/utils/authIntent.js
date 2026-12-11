import { addFavoriteTrack, addToMyList } from '../store/librarySlice'
import { normalizeTitle, toStoredTitle } from '../services/normalize'

const text = (value, max = 200) => (typeof value === 'string' ? value.slice(0, max) : '')

/** Router state can be edited by the user, so an intent is rebuilt from known fields only. */
export const sanitizeIntent = (intent) => {
  if (!intent || typeof intent !== 'object') return null
  if (intent.type === 'favorite') {
    return normalizeTitle(intent.title) ? { type: 'favorite', title: toStoredTitle(intent.title) } : null
  }
  if (intent.type === 'favoriteTrack') {
    const track = intent.track
    if (!track || typeof track.id !== 'string' || !track.id || typeof track.title !== 'string') return null
    return {
      type: 'favoriteTrack',
      track: {
        id: track.id.slice(0, 40),
        title: text(track.title),
        artist: text(track.artist),
        channel: text(track.channel),
        thumbnail: text(track.thumbnail, 500),
        duration: Number(track.duration) || 0,
      },
    }
  }
  return null
}

/** Replays the action a guest attempted before signing in. Returns a message for the user, or null if there was nothing to replay. */
export const applyAuthIntent = (dispatch, intent) => {
  const safe = sanitizeIntent(intent)
  if (!safe) return null
  if (safe.type === 'favorite') {
    dispatch(addToMyList(safe.title))
    return `Added "${safe.title.title}" to Favourites`
  }
  dispatch(addFavoriteTrack(safe.track))
  return `Added "${safe.track.title}" to Favourites`
}

/** Only same-site paths are valid places to return to after signing in. */
export const safeReturnPath = (value) => (typeof value === 'string' && /^\/(?![/\\])/.test(value) ? value : '/')
