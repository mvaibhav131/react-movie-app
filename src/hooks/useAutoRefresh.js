import { useEffect, useRef } from 'react'

/**
 * Calls `reload` every `intervalMs` while the tab is visible and online, and once more when the tab comes back to the
 * foreground or the connection returns. `reload` is expected to be cheap when cached data is still fresh.
 */
export default function useAutoRefresh(reload, intervalMs, { enabled = true } = {}) {
  const reloadRef = useRef(reload)
  reloadRef.current = reload

  useEffect(() => {
    if (!enabled) return undefined
    const run = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) reloadRef.current()
    }
    const timer = setInterval(run, intervalMs)
    document.addEventListener('visibilitychange', run)
    window.addEventListener('online', run)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', run)
      window.removeEventListener('online', run)
    }
  }, [intervalMs, enabled])
}
