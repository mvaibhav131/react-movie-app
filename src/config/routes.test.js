import { describe, expect, it } from 'vitest'
import { parseAudio, watchNowUrl, watchPath } from './routes'

describe('watchPath', () => {
  it('carries the season, episode and requested audio language', () => {
    expect(watchPath('movie', 5)).toBe('/watch/movie/5')
    expect(watchPath('movie', 5, { audio: 'hi' })).toBe('/watch/movie/5?audio=hi')
    expect(watchPath('tv', 7, { season: 1, episode: 2 })).toBe('/watch/tv/7?season=1&episode=2')
    expect(watchPath('movie', 5, { audio: undefined })).toBe('/watch/movie/5')
  })

  it('only trusts a two-letter audio code from the URL', () => {
    expect(parseAudio('hi')).toBe('hi')
    expect(parseAudio('HI')).toBe('')
    expect(parseAudio('hin')).toBe('')
    expect(parseAudio('<x>')).toBe('')
    expect(parseAudio(null)).toBe('')
  })
})

describe('watchNowUrl', () => {
  const base = 'https://vmflix.netlify.app'

  it('points movies and series at their player page on the VM Flix site', () => {
    expect(watchNowUrl('movie', 656908, { base, origin: 'http://localhost:5173' })).toBe('https://vmflix.netlify.app/watch/movie/656908')
    expect(watchNowUrl('tv', 1399, { base, origin: 'http://localhost:5173' })).toBe('https://vmflix.netlify.app/watch/tv/1399')
  })

  it('passes along the chosen audio language', () => {
    expect(watchNowUrl('movie', 858485, { base, origin: 'http://localhost:5173', audio: 'hi' })).toBe('https://vmflix.netlify.app/watch/movie/858485?audio=hi')
  })

  it('has nowhere to go when this app is already served from that site, or for other media types', () => {
    expect(watchNowUrl('movie', 1, { base, origin: 'https://vmflix.netlify.app' })).toBeNull()
    expect(watchNowUrl('person', 1, { base, origin: 'http://localhost:5173' })).toBeNull()
    expect(watchNowUrl('movie', 1, { base: 'not a url', origin: 'http://localhost:5173' })).toBeNull()
  })
})
