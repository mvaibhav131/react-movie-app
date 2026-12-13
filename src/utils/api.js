import { TMDB_API_BASE, TMDB_TOKEN, TMDB_IMAGE_BASE } from '../config/env'
import { fetchWithTimeout } from './http'
import { isSlowConnection } from './network'

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'API_ERROR' } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

const DEFAULT_TTL = 5 * 60 * 1000
const MAX_CACHE_ENTRIES = 300
/** A request that has not answered by now is stalled, not slow: give up on it and try again on a fresh connection. */
const REQUEST_TIMEOUT_MS = 10_000
const MAX_TIMEOUTS = 2
const cache = new Map()
const inflight = new Map()

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false

const buildUrl = (path, params) => {
  const url = new URL(TMDB_API_BASE + path)
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return
    url.searchParams.set(key, String(value))
  })
  url.searchParams.sort()
  return url.toString()
}

const abortError = () => new DOMException('The operation was aborted.', 'AbortError')

const withSignal = (promise, signal) => {
  if (!signal) return promise
  if (signal.aborted) return Promise.reject(abortError())
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(abortError())
    signal.addEventListener('abort', onAbort, { once: true })
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort)
        resolve(value)
      },
      (error) => {
        signal.removeEventListener('abort', onAbort)
        reject(error)
      }
    )
  })
}

const requestWithRetry = async (url, retries = 2) => {
  let lastError
  let timeouts = 0
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const response = await fetchWithTimeout(url, {
        headers: { Authorization: `Bearer ${TMDB_TOKEN}`, Accept: 'application/json' },
        timeoutMs: REQUEST_TIMEOUT_MS,
      })
      if (response.ok) return await response.json()
      if (response.status === 401) {
        throw new ApiError('TMDB rejected the access token. Check VITE_TMDB_TOKEN.', { status: 401, code: 'UNAUTHORIZED' })
      }
      if (response.status === 404) {
        throw new ApiError('Not found', { status: 404, code: 'NOT_FOUND' })
      }
      const retriable = response.status === 429 || response.status >= 500
      lastError = new ApiError(`Request failed (${response.status})`, { status: response.status })
      if (!retriable || attempt === retries) throw lastError
      const retryAfter = Number(response.headers.get('Retry-After'))
      await sleep(retryAfter > 0 ? Math.min(retryAfter, 5) * 1000 : 400 * 3 ** attempt)
    } catch (error) {
      if (error instanceof ApiError && !(error.status === 429 || error.status >= 500)) throw error
      const timedOut = error?.code === 'TIMEOUT'
      if (timedOut) timeouts += 1
      lastError = error instanceof ApiError ? error : timedOut ? new ApiError('The connection is too slow right now. Please try again.', { code: 'TIMEOUT' }) : new ApiError('Network error. Check your connection.', { code: 'NETWORK' })
      if (attempt === retries || timeouts >= MAX_TIMEOUTS) throw lastError
      // With no connection at all a retry cannot help, so say so right away.
      if (!timedOut && !(error instanceof ApiError) && isOffline()) throw new ApiError('You’re offline. Reconnect and try again.', { code: 'OFFLINE' })
      await sleep(400 * 3 ** attempt)
    }
  }
  throw lastError
}

/**
 * GET a TMDB v3 endpoint. Responses are cached and concurrent identical calls share one request.
 * Rejects with ApiError on failure (never resolves with an error object).
 * @param {string} path
 * @param {Record<string, string | number | boolean | null | undefined>} [params]
 * @param {{ signal?: AbortSignal, ttl?: number, force?: boolean }} [options]
 */
export const fetchData = async (path, params, options = {}) => {
  const { signal, ttl = DEFAULT_TTL, force = false } = options
  if (!TMDB_TOKEN) {
    throw new ApiError('TMDB access token is missing. Add VITE_TMDB_TOKEN to .env.local.', { code: 'NO_TOKEN' })
  }
  const url = buildUrl(path, params)
  const now = Date.now()
  const hit = cache.get(url)
  if (!force && hit && now - hit.at < hit.ttl) return hit.data

  let pending = inflight.get(url)
  if (!pending || force) {
    pending = requestWithRetry(url)
      .then((data) => {
        cache.set(url, { at: Date.now(), ttl, data })
        if (cache.size > MAX_CACHE_ENTRIES) cache.delete(cache.keys().next().value)
        return data
      })
      .finally(() => inflight.delete(url))
    inflight.set(url, pending)
  }
  return withSignal(pending, signal)
}

export const clearApiCache = () => cache.clear()

export const isAbortError = (error) => error?.name === 'AbortError'

const POSTER_SIZES = [185, 342, 500, 780]
const BACKDROP_SIZES = [300, 780, 1280]
// On a slow connection the biggest candidates are left out, so the browser picks a lighter file.
const SLOW_POSTER_SIZES = [185, 342, 500]
const SLOW_BACKDROP_SIZES = [300, 780]
const LIGHTER_SIZE = { w1280: 'w780', w500: 'w342', original: 'w780' }

const imageUrl = (path, size) => `${TMDB_IMAGE_BASE}/${size}${path}`

/** @param {string | null | undefined} path @param {string} size e.g. "w342" | "original" */
export const tmdbImage = (path, size = 'w342') => (path ? imageUrl(path, isSlowConnection() ? LIGHTER_SIZE[size] || size : size) : '')

export const posterSrcSet = (path) =>
  path ? (isSlowConnection() ? SLOW_POSTER_SIZES : POSTER_SIZES).map((w) => `${imageUrl(path, `w${w}`)} ${w}w`).join(', ') : undefined

export const backdropSrcSet = (path) =>
  path ? (isSlowConnection() ? SLOW_BACKDROP_SIZES : BACKDROP_SIZES).map((w) => `${imageUrl(path, `w${w}`)} ${w}w`).join(', ') : undefined
