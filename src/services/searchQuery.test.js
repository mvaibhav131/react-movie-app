import { describe, expect, it } from 'vitest'
import { MATCH_FLOOR, editDistance, fuzzyQueries, parseSearchQuery, rankByMatch, titleSimilarity } from './searchQuery'

describe('parseSearchQuery', () => {
  it('splits a trailing year from the title', () => {
    expect(parseSearchQuery('ghatak 2025')).toEqual({ title: 'ghatak', year: 2025 })
    expect(parseSearchQuery('  War  (2019) ')).toEqual({ title: 'War', year: 2019 })
  })

  it('keeps numbers that belong to the title', () => {
    expect(parseSearchQuery('1917')).toEqual({ title: '1917', year: null })
    expect(parseSearchQuery('2001 a space odyssey')).toEqual({ title: '2001 a space odyssey', year: null })
    expect(parseSearchQuery('Blade Runner 2049', { maxYear: 2027 })).toEqual({ title: 'Blade Runner 2049', year: null })
    expect(parseSearchQuery('Tiger 3')).toEqual({ title: 'Tiger 3', year: null })
  })
})

describe('titleSimilarity', () => {
  it('forgives a slipped letter in a long word and ignores accents', () => {
    expect(titleSimilarity('bahibali', 'Bāhubali: The Beginning')).toBeGreaterThan(0.8)
    expect(titleSimilarity('the dark knigt', 'The Dark Knight')).toBeGreaterThanOrEqual(MATCH_FLOOR)
  })

  it('does not forgive short words or unrelated titles', () => {
    expect(titleSimilarity('war', 'Was')).toBe(0)
    expect(titleSimilarity('ghatak', 'Ghatikachalam')).toBeLessThan(MATCH_FLOOR)
    expect(titleSimilarity('bahibali', 'Baby John')).toBeLessThan(MATCH_FLOOR)
  })

  it('treats run-together words and a word still being typed as the title', () => {
    expect(titleSimilarity('dhoom3', 'Dhoom 3')).toBeGreaterThan(0.9)
    expect(titleSimilarity('kgff', 'K.G.F: Chapter 1')).toBeGreaterThanOrEqual(MATCH_FLOOR)
    expect(titleSimilarity('bahub', 'Bāhubali: The Epic')).toBeGreaterThan(0.9)
  })
})

describe('editDistance', () => {
  it('counts a swapped pair as one edit', () => {
    expect(editDistance('kitten', 'sitting')).toBe(3)
    expect(editDistance('avenegrs', 'avengers')).toBe(1)
  })
})

describe('fuzzyQueries', () => {
  const within = (text, wanted, limit = 14) => fuzzyQueries(text, limit).includes(wanted)

  it('offers the usual transliteration and typing slips of a title', () => {
    expect(within('bahibali', 'bahubali')).toBe(true)
    expect(within('kgff', 'kgf')).toBe(true)
    expect(within('pathan', 'pathaan')).toBe(true)
    expect(within('kantaara', 'kantara')).toBe(true)
    expect(within('the dark knigt', 'the dark knig')).toBe(true)
    expect(within('dhoom3', 'dhoom 3')).toBe(true)
  })

  it('leaves short words alone, never repeats the typed text and honours the limit', () => {
    const queries = fuzzyQueries('war pushpaa', 10)
    expect(queries.length).toBeLessThanOrEqual(10)
    expect(new Set(queries).size).toBe(queries.length)
    expect(queries).not.toContain('war pushpaa')
    expect(queries.every((q) => q.startsWith('war '))).toBe(true)
    expect(fuzzyQueries('war')).toEqual([])
  })
})

describe('rankByMatch', () => {
  const t = (title, popularity) => ({ title, popularity })

  it('puts the exact name first, then close names with the better known one ahead', () => {
    const ranked = rankByMatch([t('Dangal Rising', 0.5), t('Dangel', 0.1), t('Dangal', 60), t('Dangaal', 0.2)], 'dangal')
    expect(ranked[0].title).toBe('Dangal')
    expect(ranked.map((r) => r.title)).toContain('Dangel')
  })

  it('does not let popularity lift a near miss above an exact match', () => {
    const ranked = rankByMatch([t('Dangal', 1000), t('Pathan', 0), t('Pathaan', 1000)], 'pathan')
    expect(ranked[0].title).toBe('Pathan')
  })
})
