import { describe, expect, it } from 'vitest'
import { describeToss, normalizeScorecard, normalizeSquads, teamOfInning } from './scorecard'

// Shape taken from CricAPI's documented match_scorecard / match_squad responses.
const card = {
  scorecard: [
    {
      inning: 'Kolkata Knight Riders Inning 1',
      batting: [
        { batsman: { id: 'a', name: 'Venkatesh Iyer' }, dismissal: 'bowled', 'dismissal-text': 'b T Natarajan', r: 6, b: 13, '4s': 1, '6s': 0, sr: 46.15 },
        { batsman: { id: 'b', name: 'Andre Russell' }, dismissal: '', 'dismissal-text': '', r: 49, b: 25, '4s': 3, '6s': 4, sr: '196' },
        { batsman: { id: 'c', name: 'Umesh Yadav' } },
      ],
      bowling: [{ bowler: { id: 'd', name: 'Bhuvneshwar Kumar' }, o: 4, m: 0, r: 37, w: 1, nb: 0, wd: 1, eco: 9.2 }],
      extras: { r: 9, b: 2, lb: 4, w: 3, nb: 0, p: 0 },
      totals: { R: 175, O: 20, W: 8, RR: 8.75 },
    },
    { inning: 'Empty Inning 2', batting: [], bowling: [] },
    null,
  ],
}

describe('normalizeScorecard', () => {
  it('reads batting, bowling, extras and the innings total', () => {
    const [inning, ...rest] = normalizeScorecard(card)
    expect(rest).toEqual([])
    expect(inning).toMatchObject({
      title: 'Kolkata Knight Riders Inning 1',
      team: 'Kolkata Knight Riders',
      total: { runs: 175, wickets: 8, overs: 20, runRate: 8.75 },
      extras: { runs: 9, byes: 2, legByes: 4, wides: 3, noBalls: 0, penalty: 0 },
    })
    expect(inning.bowling[0]).toEqual({ name: 'Bhuvneshwar Kumar', overs: 4, maidens: 0, runs: 37, wickets: 1, economy: 9.2 })
  })

  it('tells out, not out and did-not-bat apart and keeps numbers numeric', () => {
    const [inning] = normalizeScorecard(card)
    expect(inning.batting[0]).toMatchObject({ state: 'out', dismissal: 'b T Natarajan', runs: 6, balls: 13, fours: 1, sixes: 0, strikeRate: 46.15 })
    expect(inning.batting[1]).toMatchObject({ state: 'notout', dismissal: '', strikeRate: 196 })
    expect(inning.batting[2]).toMatchObject({ state: 'dnb', runs: null, balls: null })
  })

  it('returns nothing for missing or malformed data', () => {
    expect(normalizeScorecard(undefined)).toEqual([])
    expect(normalizeScorecard({ scorecard: 'nope' })).toEqual([])
    expect(normalizeScorecard({ scorecard: [{ inning: 'X Inning 1' }] })).toEqual([])
  })
})

describe('normalizeSquads', () => {
  it('keeps teams with players and only https player images', () => {
    const squads = normalizeSquads([
      { teamName: 'Sunrisers Hyderabad', players: [{ name: 'Glenn Phillips', role: 'WK-Batsman', battingStyle: 'Right Handed Bat', playerImg: 'https://img.example/p.jpg' }, { name: '' }] },
      { teamName: 'Empty XI', players: [] },
      { teamName: '', players: [{ name: 'Nobody' }] },
    ])
    expect(squads).toHaveLength(1)
    expect(squads[0].players).toEqual([{ name: 'Glenn Phillips', role: 'WK-Batsman', battingStyle: 'Right Handed Bat', bowlingStyle: '', image: 'https://img.example/p.jpg' }])
    expect(normalizeSquads([{ teamName: 'A', players: [{ name: 'B', playerImg: 'javascript:alert(1)' }] }])[0].players[0].image).toBe('')
    expect(normalizeSquads(null)).toEqual([])
  })
})

describe('helpers', () => {
  it('strips the innings suffix and phrases the toss', () => {
    expect(teamOfInning('India Inning 2')).toBe('India')
    expect(teamOfInning('India Women Innings 1')).toBe('India Women')
    expect(describeToss({ tossWinner: 'India', tossChoice: 'bat' })).toBe('India won the toss and chose to bat')
    expect(describeToss({ tossWinner: 'India' })).toBe('India won the toss')
    expect(describeToss({})).toBe('')
  })
})
