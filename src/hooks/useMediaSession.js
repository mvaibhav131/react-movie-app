import { useCallback, useEffect, useRef } from 'react'

// Browsers pause a page's media right as the screen turns off; a pause this soon after "hidden" is not the listener's.
const RESUME_WINDOW_MS = 2000
const RESUME_ATTEMPTS = 3
const RESUME_DELAY_MS = 300
const ACTIONS = ['play', 'pause', 'previoustrack', 'nexttrack']

const sessionApi = () => (typeof navigator !== 'undefined' && 'mediaSession' in navigator ? navigator.mediaSession : null)

const setHandler = (action, handler) => {
  try {
    sessionApi()?.setActionHandler(action, handler)
  } catch {
    /* this browser doesn't support the action */
  }
}

/**
 * Keeps a YouTube-backed player usable with the screen off:
 * - shows the song and play / pause / previous / next on the lock screen and notification shade (Media Session API);
 * - when the page is hidden and the browser pauses the player straight away, asks the player to continue.
 * Returns `onPlay` / `onPause` to pass to the player so the hook knows its state. `playerRef` must hold a
 * react-player instance. Whether audio survives the screen turning off is up to the browser and YouTube's embed.
 */
export default function useMediaSession({ track, playerRef, hasPrevious, hasNext, onPrevious, onNext }) {
  const playing = useRef(false)
  const userPaused = useRef(false)
  const hiddenAt = useRef(0)
  const wasPlaying = useRef(false)
  const attempts = useRef(0)
  const timer = useRef(0)
  const callbacks = useRef({})
  callbacks.current = { onPrevious, onNext }

  const control = useCallback(
    (method) => {
      try {
        playerRef.current?.getInternalPlayer?.()?.[method]?.()
      } catch {
        /* player not ready */
      }
    },
    [playerRef]
  )

  useEffect(() => {
    const session = sessionApi()
    if (!session || !track || typeof MediaMetadata === 'undefined') return
    const hq = `https://i.ytimg.com/vi/${encodeURIComponent(track.id)}/hqdefault.jpg`
    session.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artist,
      album: track.channel,
      artwork: [
        { src: track.thumbnail, sizes: '320x180', type: 'image/jpeg' },
        { src: hq, sizes: '480x360', type: 'image/jpeg' },
      ],
    })
  }, [track])

  useEffect(() => {
    if (!sessionApi()) return undefined
    setHandler('play', () => {
      userPaused.current = false
      control('playVideo')
    })
    setHandler('pause', () => {
      userPaused.current = true
      control('pauseVideo')
    })
    setHandler('previoustrack', hasPrevious ? () => callbacks.current.onPrevious?.() : null)
    setHandler('nexttrack', hasNext ? () => callbacks.current.onNext?.() : null)
    return () => ACTIONS.forEach((action) => setHandler(action, null))
  }, [control, hasPrevious, hasNext])

  useEffect(
    () => () => {
      const session = sessionApi()
      if (!session) return
      session.metadata = null
      session.playbackState = 'none'
    },
    []
  )

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        hiddenAt.current = Date.now()
        wasPlaying.current = playing.current && !userPaused.current
        attempts.current = 0
      } else {
        clearTimeout(timer.current)
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      clearTimeout(timer.current)
    }
  }, [])

  const onPlay = useCallback(() => {
    playing.current = true
    userPaused.current = false
    const session = sessionApi()
    if (session) session.playbackState = 'playing'
  }, [])

  const onPause = useCallback(() => {
    playing.current = false
    const session = sessionApi()
    if (session) session.playbackState = 'paused'
    const justHidden = document.hidden && Date.now() - hiddenAt.current < RESUME_WINDOW_MS
    if (justHidden && wasPlaying.current && !userPaused.current && attempts.current < RESUME_ATTEMPTS) {
      attempts.current += 1
      clearTimeout(timer.current)
      timer.current = setTimeout(() => control('playVideo'), RESUME_DELAY_MS)
    }
  }, [control])

  return { onPlay, onPause }
}
