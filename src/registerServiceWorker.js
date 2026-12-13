const sameOriginAssets = (urls) => {
  const prefix = `${window.location.origin}${import.meta.env.BASE_URL}assets/`
  return urls.filter((url) => url.startsWith(prefix))
}

/**
 * Registers the service worker (public/sw.js) in production builds. Once it is running, the page tells it which
 * script and style files it already loaded, because those were fetched before the worker could save them.
 */
export const registerServiceWorker = () => {
  if (!import.meta.env.PROD || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .then(() => navigator.serviceWorker.ready)
      .then((registration) => {
        const urls = sameOriginAssets(performance.getEntriesByType('resource').map((entry) => entry.name))
        if (urls.length) registration.active?.postMessage({ type: 'SAVE_URLS', urls })
      })
      .catch(() => {})
  })
}
