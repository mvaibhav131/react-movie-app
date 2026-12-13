import { describe, expect, it } from 'vitest'
import { spokenQuery } from './useVoiceSearch'

describe('spokenQuery', () => {
  it('turns what was heard into search text', () => {
    expect(spokenQuery('  Bahubali   2. ')).toBe('Bahubali 2')
    expect(spokenQuery('ghatak 2025?')).toBe('ghatak 2025')
    expect(spokenQuery(undefined)).toBe('')
  })
})
