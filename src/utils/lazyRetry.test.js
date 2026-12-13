import { describe, expect, it, vi } from 'vitest'
import { importWithRetry } from './lazyRetry'

describe('importWithRetry', () => {
  it('loads again when a chunk fails once or twice', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('Failed to fetch')).mockRejectedValueOnce(new Error('Failed to fetch')).mockResolvedValue({ default: 'page' })
    await expect(importWithRetry(load, { delayMs: 1 })).resolves.toEqual({ default: 'page' })
    expect(load).toHaveBeenCalledTimes(3)
  })

  it('gives up with the original error after the retries are used', async () => {
    const error = new Error('Failed to fetch')
    const load = vi.fn().mockRejectedValue(error)
    await expect(importWithRetry(load, { retries: 1, delayMs: 1 })).rejects.toBe(error)
    expect(load).toHaveBeenCalledTimes(2)
  })
})
