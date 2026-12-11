import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchWithTimeout } from './http'

const hangingFetch = () =>
  vi.fn(
    (_url, { signal }) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
      })
  )

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('fetchWithTimeout', () => {
  it('rejects with a TimeoutError when the server never answers', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', hangingFetch())
    const result = expect(fetchWithTimeout('https://example.test', { timeoutMs: 1000 })).rejects.toMatchObject({ name: 'TimeoutError', code: 'TIMEOUT' })
    await vi.advanceTimersByTimeAsync(1000)
    await result
  })

  it('keeps a caller abort as an AbortError, not a timeout', async () => {
    vi.stubGlobal('fetch', hangingFetch())
    const controller = new AbortController()
    const result = expect(fetchWithTimeout('https://example.test', { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' })
    controller.abort()
    await result
  })

  it('returns the response and stops the timer when the server answers in time', async () => {
    vi.useFakeTimers()
    const response = { ok: true }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response))
    await expect(fetchWithTimeout('https://example.test', { timeoutMs: 1000 })).resolves.toBe(response)
    expect(vi.getTimerCount()).toBe(0)
  })
})
