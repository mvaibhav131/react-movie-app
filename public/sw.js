/* eslint-env serviceworker */
/*
 * VM Flix service worker: keeps the app usable on slow, flaky or missing connections.
 *
 *   page (HTML)            network first; a saved copy is shown if the network has not answered in a few seconds
 *   /assets/* (hashed)     cache first, they never change
 *   TMDB API               a recent saved copy at once, otherwise network first with the saved copy as the fallback
 *   TMDB images            cache first
 *   /*.json data files     like the API
 *   Google Fonts           cached after the first load
 *
 * Everything else (YouTube, video, music and cricket APIs, anything that is not a GET) is left alone.
 */
const VERSION = 'v1'
const SHELL = `vmflix-shell-${VERSION}`
const ASSETS = `vmflix-assets-${VERSION}`
const API = `vmflix-api-${VERSION}`
const IMAGES = `vmflix-images-${VERSION}`
const DATA = `vmflix-data-${VERSION}`
const FONTS = `vmflix-fonts-${VERSION}`
const CURRENT = [SHELL, ASSETS, API, IMAGES, DATA, FONTS]

const LIMITS = { [ASSETS]: 150, [API]: 150, [IMAGES]: 300 }
/** How long a slow network gets before a saved copy is shown instead (the request itself carries on and refreshes the copy). */
const PATIENCE_MS = 3500
/** A saved copy this young is shown straight away: lists and details barely change within minutes. */
const API_FRESH_MS = 10 * 60 * 1000
const DATA_FRESH_MS = 30 * 60 * 1000

const BASE = new URL('./', self.registration.scope).pathname
const SHELL_URL = `${BASE}index.html`
const ASSETS_PATH = `${BASE}assets/`
const API_ORIGIN = 'https://api.themoviedb.org'
const IMAGE_ORIGIN = 'https://image.tmdb.org'

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Cached API and data responses carry the time they were saved, so a recent copy can be shown without waiting for the network. */
const SAVED_AT = 'x-vmflix-saved-at'
const ageOf = (response) => Date.now() - (Number(response.headers.get(SAVED_AT)) || 0)
const stamped = async (response) => {
  const headers = new Headers(response.headers)
  headers.set(SAVED_AT, String(Date.now()))
  // the body is already decoded here, so the encoding it came with must not be claimed again
  headers.delete('content-encoding')
  headers.delete('content-length')
  return new Response(await response.blob(), { status: response.status, statusText: response.statusText, headers })
}

/** Oldest entries go first; a rewritten entry moves to the end, so this keeps the recently used ones. */
const trim = async (cacheName) => {
  const limit = LIMITS[cacheName]
  if (!limit) return
  const cache = await caches.open(cacheName)
  const keys = await cache.keys()
  await Promise.all(keys.slice(0, Math.max(0, keys.length - limit)).map((key) => cache.delete(key)))
}

const store = async (cacheName, key, response) => {
  const cache = await caches.open(cacheName)
  await cache.put(key, response)
  await trim(cacheName)
}

/** A server problem is worth falling back from; a 404 or other client error is a real answer. */
const usable = (response) => !!response && response.status < 500 && response.status !== 429

/**
 * Network first, for data that changes. With a saved copy:
 *   - a copy younger than `freshMs` is shown at once (the network request still runs and refreshes it);
 *   - an older copy is shown if the network has not answered within PATIENCE_MS or fails.
 * Without a copy the viewer waits for the network. The network request is never cut short.
 */
const networkFirst = async (event, cacheName, { key = event.request, freshMs = 0 } = {}) => {
  const cache = await caches.open(cacheName)
  const saved = await cache.match(key)
  const network = fetch(event.request).then((response) => {
    if (response.ok) event.waitUntil(stamped(response.clone()).then((copy) => store(cacheName, key, copy)))
    return response
  })
  event.waitUntil(network.catch(() => {}))
  if (!saved) return network
  if (ageOf(saved) < freshMs) return saved
  return Promise.race([network.then((r) => (usable(r) ? r : saved), () => saved), wait(PATIENCE_MS).then(() => saved)])
}

const cacheFirst = async (event, cacheName, requestFor = (request) => request) => {
  const cache = await caches.open(cacheName)
  const saved = await cache.match(event.request.url)
  if (saved) return saved
  let response
  try {
    response = await fetch(requestFor(event.request))
  } catch (error) {
    // e.g. a CORS fetch refused: let the page try the request as it made it
    return fetch(event.request)
  }
  if (response.ok) event.waitUntil(store(cacheName, event.request.url, response.clone()))
  return response
}

const staleWhileRevalidate = async (event, cacheName) => {
  const cache = await caches.open(cacheName)
  const saved = await cache.match(event.request)
  const refresh = fetch(event.request)
    .then((response) => {
      if (response.ok) event.waitUntil(store(cacheName, event.request, response.clone()))
      return response
    })
    .catch(() => null)
  event.waitUntil(refresh)
  return saved || (await refresh) || Response.error()
}

/** Every page is the same app shell, so one saved copy of index.html serves all routes. */
const page = async (event) => {
  const cache = await caches.open(SHELL)
  const saved = await cache.match(SHELL_URL)
  const network = fetch(event.request).then((response) => {
    if (response.ok && (response.headers.get('content-type') || '').includes('text/html')) event.waitUntil(cache.put(SHELL_URL, response.clone()))
    return response
  })
  event.waitUntil(network.catch(() => {}))
  if (!saved) return network
  return Promise.race([network.then((r) => (usable(r) ? r : saved), () => saved), wait(PATIENCE_MS).then(() => saved)])
}

/** TMDB images are fetched with CORS so the saved copy is a normal response, not an opaque one that counts for far more storage. */
const imageRequest = (request) => new Request(request.url, { mode: 'cors', credentials: 'omit' })

self.addEventListener('install', (event) => {
  self.skipWaiting()
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) => cache.add(new Request(SHELL_URL, { cache: 'reload' })))
      .catch(() => {})
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name.startsWith('vmflix-') && !CURRENT.includes(name)).map((name) => caches.delete(name))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || request.headers.has('range') || ['video', 'audio'].includes(request.destination)) return
  const url = new URL(request.url)

  if (url.origin === self.location.origin) {
    if (request.mode === 'navigate') return event.respondWith(page(event))
    if (url.pathname.startsWith(ASSETS_PATH)) return event.respondWith(cacheFirst(event, ASSETS))
    if (url.pathname.endsWith('.json')) return event.respondWith(networkFirst(event, DATA, { freshMs: DATA_FRESH_MS }))
    if (/\.(?:svg|avif|png|jpe?g|webp|ico|woff2?)$/i.test(url.pathname)) return event.respondWith(staleWhileRevalidate(event, ASSETS))
    return undefined
  }
  if (url.origin === API_ORIGIN) return event.respondWith(networkFirst(event, API, { key: request.url, freshMs: API_FRESH_MS }))
  if (url.origin === IMAGE_ORIGIN) return event.respondWith(cacheFirst(event, IMAGES, imageRequest))
  if (url.hostname === 'fonts.googleapis.com') return event.respondWith(staleWhileRevalidate(event, FONTS))
  if (url.hostname === 'fonts.gstatic.com') return event.respondWith(cacheFirst(event, FONTS))
  return undefined
})

/**
 * The files the page loaded before this worker took control were fetched without it. The page reports them
 * so they are saved too, which is what lets a second visit (and an offline one) start without the network.
 */
self.addEventListener('message', (event) => {
  if (event.data?.type !== 'SAVE_URLS') return
  const urls = (Array.isArray(event.data.urls) ? event.data.urls : [])
    .filter((value) => typeof value === 'string')
    .map((value) => new URL(value, self.location.origin))
    .filter((url) => url.origin === self.location.origin && url.pathname.startsWith(ASSETS_PATH))
    .slice(0, 100)
  event.waitUntil(
    caches.open(ASSETS).then((cache) =>
      Promise.all(
        urls.map(async (url) => {
          if (await cache.match(url.href)) return
          try {
            const response = await fetch(url.href)
            if (response.ok) await cache.put(url.href, response)
          } catch (error) {
            // it will be saved the first time it is needed
          }
        })
      ).then(() => trim(ASSETS))
    )
  )
})
