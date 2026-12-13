import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../config/env', () => ({ TMDB_API_BASE: 'https://tmdb.test/3', TMDB_TOKEN: 'token', TMDB_IMAGE_BASE: 'https://img.test/t/p' }))

const { fetchData, clearApiCache, tmdbImage, posterSrcSet, backdropSrcSet } = await import('./api')

const json = (body, status = 200) => ({ ok: status < 400, status, headers: new Headers(), json: async () => body })
const hang = (_url, init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))))
const setOnline = (value) => Object.defineProperty(navigator, 'onLine', { value, configurable: true })

beforeEach(() => {
  clearApiCache()
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  setOnline(true)
})

describe('fetchData on a bad connection', () => {
  it('gives up on a stalled request instead of waiting forever, after one retry on a fresh connection', async () => {
    const fetchMock = vi.fn(hang)
    vi.stubGlobal('fetch', fetchMock)
    const result = expect(fetchData('/trending/all/day')).rejects.toMatchObject({ code: 'TIMEOUT', message: expect.stringContaining('too slow') })
    await vi.advanceTimersByTimeAsync(30_000)
    await result
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('recovers when the retry gets through', async () => {
    const fetchMock = vi.fn().mockImplementationOnce(hang).mockResolvedValue(json({ results: [1] }))
    vi.stubGlobal('fetch', fetchMock)
    const result = fetchData('/movie/popular')
    await vi.advanceTimersByTimeAsync(15_000)
    await expect(result).resolves.toEqual({ results: [1] })
  })

  it('reports being offline right away rather than retrying', async () => {
    setOnline(false)
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    vi.stubGlobal('fetch', fetchMock)
    await expect(fetchData('/movie/offline')).rejects.toMatchObject({ code: 'OFFLINE' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('still retries a plain network error while the browser believes it is online', async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValue(json({ ok: true }))
    vi.stubGlobal('fetch', fetchMock)
    const result = fetchData('/movie/flaky')
    await vi.advanceTimersByTimeAsync(1_000)
    await expect(result).resolves.toEqual({ ok: true })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('does not retry a 404', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({}, 404))
    vi.stubGlobal('fetch', fetchMock)
    await expect(fetchData('/movie/0')).rejects.toMatchObject({ code: 'NOT_FOUND' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('image sizes on a slow connection', () => {
  const slow = (effectiveType, saveData = false) => Object.defineProperty(navigator, 'connection', { value: { effectiveType, saveData }, configurable: true })
  afterEach(() => delete navigator.connection)

  it('uses the normal sizes on a fast connection or when the browser does not say', () => {
    expect(tmdbImage('/a.jpg', 'w1280')).toBe('https://img.test/t/p/w1280/a.jpg')
    slow('4g')
    expect(tmdbImage('/a.jpg', 'w1280')).toBe('https://img.test/t/p/w1280/a.jpg')
    expect(backdropSrcSet('/a.jpg')).toContain('1280w')
  })

  it('steps big images down and leaves the largest candidates out of srcsets', () => {
    slow('3g')
    expect(tmdbImage('/a.jpg', 'w1280')).toBe('https://img.test/t/p/w780/a.jpg')
    expect(tmdbImage('/a.jpg', 'w500')).toBe('https://img.test/t/p/w342/a.jpg')
    expect(tmdbImage('/a.jpg', 'w185')).toBe('https://img.test/t/p/w185/a.jpg')
    expect(backdropSrcSet('/a.jpg')).toBe('https://img.test/t/p/w300/a.jpg 300w, https://img.test/t/p/w780/a.jpg 780w')
    expect(posterSrcSet('/a.jpg')).toBe('https://img.test/t/p/w185/a.jpg 185w, https://img.test/t/p/w342/a.jpg 342w, https://img.test/t/p/w500/a.jpg 500w')
  })

  it('also lightens images when data saver is on', () => {
    slow('4g', true)
    expect(tmdbImage('/a.jpg', 'w1280')).toBe('https://img.test/t/p/w780/a.jpg')
  })
})
