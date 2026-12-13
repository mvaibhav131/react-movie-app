import { lazy } from 'react'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Runs a dynamic `import()` again when it fails, since a code chunk often fails once on a weak connection and loads fine a moment later. */
export const importWithRetry = async (load, { retries = 2, delayMs = 800 } = {}) => {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await load()
    } catch (error) {
      if (attempt >= retries) throw error
      await sleep(delayMs * (attempt + 1))
    }
  }
}

/** `React.lazy` whose chunk load is retried; use it as a drop-in. */
export default function lazyWithRetry(load, options) {
  return lazy(() => importWithRetry(load, options))
}
