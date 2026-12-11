import { describe, expect, it } from 'vitest'
import { applyAudio, audioOptions } from './availability'

const upload = (id, audioLanguage) => ({ id, kind: 'youtube', provider: 'youtube', audioLanguage, url: `https://www.youtube.com/watch?v=${id}` })

describe('audioOptions', () => {
  it('lists the original first, then the dubs that play here', () => {
    expect(audioOptions({ originalLanguage: 'kn', sources: [upload('a'), upload('b', 'hi')] })).toEqual([
      { lang: 'kn', label: 'Kannada', available: true },
      { lang: 'hi', label: 'Hindi', available: true },
    ])
  })

  it('marks a language that has no upload here as not available', () => {
    expect(audioOptions({ originalLanguage: 'en', sources: [upload('d', 'hi')] })).toEqual([
      { lang: 'en', label: 'English', available: false },
      { lang: 'hi', label: 'Hindi', available: true },
    ])
    expect(audioOptions({ originalLanguage: 'ta', sources: [upload('a')], hindiDubKnown: true }).map((o) => [o.lang, o.available])).toEqual([
      ['ta', true],
      ['hi', false],
    ])
  })

  it('treats every language as available when nothing plays here, because the title links out with the choice', () => {
    expect(audioOptions({ originalLanguage: 'ta', hindiDubKnown: true }).map((o) => o.available)).toEqual([true, true])
  })

  it('offers nothing to choose when there is a single language', () => {
    expect(audioOptions({ originalLanguage: 'kn', sources: [upload('a')] })).toEqual([])
    expect(audioOptions({ originalLanguage: 'hi', sources: [upload('a')], hindiDubKnown: true })).toEqual([])
    expect(audioOptions({ originalLanguage: 'kn' })).toEqual([])
  })
})

describe('applyAudio', () => {
  const availability = { status: 'playable', sources: [upload('orig'), upload('dub', 'hi')], tracks: { audio: [], subtitles: [], maxHeight: 0 } }

  it('moves the chosen audio first and reports it as the audio track', () => {
    const view = applyAudio(availability, 'hi')
    expect(view.sources.map((s) => s.id)).toEqual(['dub', 'orig'])
    expect(view.tracks.audio).toEqual([{ lang: 'hi', label: 'Hindi' }])
    expect(availability.sources.map((s) => s.id)).toEqual(['orig', 'dub'])
  })

  it('leaves the order alone without a choice or without an upload in that language', () => {
    expect(applyAudio(availability, '')).toBe(availability)
    expect(applyAudio(availability, 'ta').sources.map((s) => s.id)).toEqual(['orig', 'dub'])
    expect(applyAudio(null, 'hi')).toBeNull()
  })
})
