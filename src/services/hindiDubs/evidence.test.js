import { describe, expect, it } from 'vitest'
import { hasHindiRelease, hasHindiTitle, hindiDubEntry, hindiDubEvidence } from './evidence'

const TODAY = '2026-12-11'
const release = (...languages) => ({ results: [{ iso_3166_1: 'IN', release_dates: languages.map((iso_639_1) => ({ iso_639_1, type: 3 })) }] })
const translation = (title) => ({ translations: [{ iso_639_1: 'hi', data: { title } }] })
const film = (extra = {}) => ({ id: 1, title: 'Pushpa', poster_path: '/p.jpg', original_language: 'te', release_date: '2021-12-17', runtime: 179, vote_count: 3000, vote_average: 7.04, genres: [{ id: 28 }, { id: 18 }], ...extra })

describe('signals', () => {
  it('finds a Hindi release in any country and a Hindi translation that has a title', () => {
    expect(hasHindiRelease(release('te', 'hi'))).toBe(true)
    expect(hasHindiRelease(release('te'))).toBe(false)
    expect(hasHindiRelease(undefined)).toBe(false)
    expect(hasHindiTitle(translation('पुष्पा'))).toBe(true)
    expect(hasHindiTitle(translation('  '))).toBe(false)
    expect(hasHindiTitle({ translations: [{ iso_639_1: 'ta', data: { title: 'x' } }] })).toBe(false)
  })
})

describe('hindiDubEvidence', () => {
  it('trusts a Hindi release first', () => {
    expect(hindiDubEvidence(film({ release_dates: release('hi') }), TODAY)).toBe('rel')
    expect(hindiDubEvidence(film({ release_dates: release('hi'), vote_count: 3, release_date: '1998-01-01' }), TODAY)).toBe('rel')
  })

  it('accepts a Hindi translation only for recent, well-voted films', () => {
    expect(hindiDubEvidence(film({ translations: translation('पुष्पा') }), TODAY)).toBe('tr')
    expect(hindiDubEvidence(film({ translations: translation('पुष्पा'), vote_count: 99 }), TODAY)).toBeNull()
    expect(hindiDubEvidence(film({ translations: translation('पुष्पा'), release_date: '2004-12-31' }), TODAY)).toBeNull()
    expect(hindiDubEvidence(film({ translations: translation('') }), TODAY)).toBeNull()
  })

  it('needs evidence and an eligible film', () => {
    expect(hindiDubEvidence(film(), TODAY)).toBeNull()
    expect(hindiDubEvidence(film({ original_language: 'fr', release_dates: release('hi') }), TODAY)).toBeNull()
    expect(hindiDubEvidence(film({ release_dates: release('hi'), adult: true }), TODAY)).toBeNull()
    expect(hindiDubEvidence(film({ release_dates: release('hi'), release_date: '2027-01-01' }), TODAY)).toBeNull()
    expect(hindiDubEvidence(film({ release_dates: release('hi'), release_date: '' }), TODAY)).toBeNull()
    expect(hindiDubEvidence(film({ release_dates: release('hi'), runtime: 20 }), TODAY)).toBeNull()
    expect(hindiDubEvidence(film({ release_dates: release('hi'), runtime: 0 }), TODAY)).toBe('rel')
    expect(hindiDubEvidence(null, TODAY)).toBeNull()
  })

  describe('English films', () => {
    const english = (extra = {}) => film({ original_language: 'en', title: 'Spider-Man', release_date: '2021-12-15', vote_count: 20000, ...extra })

    it('accepts a Hindi release like any other film', () => {
      expect(hindiDubEvidence(english({ release_dates: release('hi'), vote_count: 5 }), TODAY)).toBe('rel')
    })

    it('does not take a Hindi title alone as proof, because nearly every Hollywood film has one', () => {
      expect(hindiDubEvidence(english({ translations: translation('स्पाइडर मैन') }), TODAY)).toBeNull()
      expect(hindiDubEvidence(english({ translations: translation('स्पाइडर मैन'), release_dates: release('') }), TODAY)).toBe('tr')
    })

    it('needs a release in India, and many votes unless the film is recent', () => {
      const inIndia = release('')
      const abroad = { results: [{ iso_3166_1: 'US', release_dates: [{ iso_639_1: '', type: 3 }] }] }
      expect(hindiDubEvidence(english({ translations: translation('x'), release_dates: abroad }), TODAY)).toBeNull()
      expect(hindiDubEvidence(english({ translations: translation('x'), release_dates: inIndia, vote_count: 999 }), TODAY)).toBeNull()
      expect(hindiDubEvidence(english({ translations: translation('x'), release_dates: inIndia, vote_count: 1000 }), TODAY)).toBe('tr')
      expect(hindiDubEvidence(english({ translations: translation('x'), release_dates: inIndia, vote_count: 100, release_date: '2026-06-01' }), TODAY)).toBe('tr')
      expect(hindiDubEvidence(english({ translations: translation('x'), release_dates: inIndia, vote_count: 99, release_date: '2026-06-01' }), TODAY)).toBeNull()
      expect(hindiDubEvidence(english({ translations: translation('x'), release_dates: inIndia, vote_count: 500, release_date: '2004-05-01' }), TODAY)).toBeNull()
    })
  })
})

describe('hindiDubEntry', () => {
  it('stores a compact record', () => {
    expect(hindiDubEntry(film({ release_dates: release('hi') }), TODAY)).toEqual({ id: 1, t: 'Pushpa', p: '/p.jpg', d: '2021-12-17', l: 'te', r: 7, v: 3000, g: [28, 18], e: 'rel' })
  })

  it('skips films without evidence or without a poster', () => {
    expect(hindiDubEntry(film(), TODAY)).toBeNull()
    expect(hindiDubEntry(film({ release_dates: release('hi'), poster_path: null }), TODAY)).toBeNull()
  })
})
