import { describe, expect, it } from 'vitest'
import { castContradictions, personCandidates, personsNamedInTitle } from './verify'

describe('personCandidates', () => {
  it('pulls cast names out of the way titles credit them', () => {
    expect(personCandidates('Vishwanath | Shatrughan Sinha, Reena Roy - Full Movie')).toEqual(['Vishwanath', 'Shatrughan Sinha', 'Reena Roy'])
  })

  it('drops labels, quality tags and other non-people', () => {
    expect(personCandidates('Pushpa Full Movie Hindi Dubbed 4K | Allu Arjun & Rashmika Mandanna | Sukumar')).toEqual([
      'Allu Arjun',
      'Rashmika Mandanna',
      'Sukumar',
    ])
  })
})

describe('personsNamedInTitle', () => {
  it('keeps only real people, and never the film or channel name', async () => {
    const people = {
      'Reena Roy': [{ id: 5, name: 'Reena Roy', popularity: 6 }],
      Goldmines: [{ id: 6, name: 'Goldmines', popularity: 9 }],
    }
    const groups = await personsNamedInTitle('Vishwanath | Reena Roy | Goldmines', {
      filmTitle: 'Vishwanath & Sons',
      blocked: ['Goldmines'],
      searchPerson: async (name) => people[name] || [],
    })
    expect(groups).toEqual([{ candidate: 'Reena Roy', people: [{ id: 5, name: 'Reena Roy', popularity: 6 }] }])
  })

  it('ignores parts that name no known person', async () => {
    const groups = await personsNamedInTitle('वकील बना गैंगस्टर! | Vishwanath Full Movie', {
      filmTitle: 'Vishwanath & Sons',
      searchPerson: async () => [],
    })
    expect(groups).toEqual([])
  })
})

describe('castContradictions', () => {
  const credits = { cast: [{ id: 1 }, { id: 2 }], crew: [{ id: 3 }] }

  it('flags a known person the film cannot claim', () => {
    expect(castContradictions([{ candidate: 'Shatrughan Sinha', people: [{ id: 9 }] }], credits)).toHaveLength(1)
  })

  it('accepts people from the cast or the crew', () => {
    const groups = [
      { candidate: 'Allu Arjun', people: [{ id: 1 }] },
      { candidate: 'Sukumar', people: [{ id: 3 }, { id: 8 }] },
    ]
    expect(castContradictions(groups, credits)).toEqual([])
  })
})
