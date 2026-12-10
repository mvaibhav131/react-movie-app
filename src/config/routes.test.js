import { describe, expect, it } from 'vitest'
import { watchNowUrl } from './routes'

describe('watchNowUrl', () => {
  const base = 'https://vmflix.netlify.app'

  it('points movies and series at their player page on the VM Flix site', () => {
    expect(watchNowUrl('movie', 656908, { base, origin: 'http://localhost:5173' })).toBe('https://vmflix.netlify.app/watch/movie/656908')
    expect(watchNowUrl('tv', 1399, { base, origin: 'http://localhost:5173' })).toBe('https://vmflix.netlify.app/watch/tv/1399')
  })

  it('has nowhere to go when this app is already served from that site, or for other media types', () => {
    expect(watchNowUrl('movie', 1, { base, origin: 'https://vmflix.netlify.app' })).toBeNull()
    expect(watchNowUrl('person', 1, { base, origin: 'http://localhost:5173' })).toBeNull()
    expect(watchNowUrl('movie', 1, { base: 'not a url', origin: 'http://localhost:5173' })).toBeNull()
  })
})
