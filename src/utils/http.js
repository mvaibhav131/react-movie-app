/**
 * `fetch` with a time limit. The request is aborted when the caller's signal aborts (rethrown as AbortError, as usual)
 * or when `timeoutMs` passes without a response, which rejects with a `TimeoutError` (code "TIMEOUT") instead.
 */
export const fetchWithTimeout = async (url, { signal, timeoutMs = 12000, ...init } = {}) => {
  const controller = new AbortController()
  let timedOut = false
  const onAbort = () => controller.abort()
  if (signal?.aborted) controller.abort()
  else signal?.addEventListener('abort', onAbort, { once: true })
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)

  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } catch (error) {
    if (timedOut && !signal?.aborted) {
      throw Object.assign(new Error('The request took too long. Please check your connection and try again.'), { name: 'TimeoutError', code: 'TIMEOUT' })
    }
    throw error
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}
