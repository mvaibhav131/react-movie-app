import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../config/env', () => ({ CRICAPI_KEY: 'test-key', SPORTSDB_KEY: '123' }))

const { loadMatchDetail } = await import('./cricketService')

const ok = (body) => ({ ok: true, status: 200, json: async () => body })

const info = (extra = {}) => ({
  status: 'success',
  data: { id: 'm1', name: 'India vs Australia, 1st T20I', matchType: 't20', status: 'India won by 5 wkts', teams: ['India', 'Australia'], score: [], matchStarted: true, matchEnded: true, tossWinner: 'India', tossChoice: 'bowl', ...extra },
})

const mockFetch = (handlers) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) => {
      const endpoint = new URL(String(url)).pathname.split('/').pop()
      return handlers[endpoint]()
    })
  )

afterEach(() => vi.unstubAllGlobals())

describe('loadMatchDetail (CricAPI)', () => {
  it('does not spend paid scorecard calls on matches the provider says have none', async () => {
    mockFetch({ match_info: () => ok(info({ fantasyEnabled: false })) })
    const detail = await loadMatchDetail('cricapi:m1', { force: true })
    expect(detail.match).toMatchObject({ id: 'cricapi:m1', status: 'completed', format: 't20' })
    expect(detail.toss).toBe('India won the toss and chose to bowl')
    expect(detail.scorecard).toBeNull()
    expect(detail.squads).toBeNull()
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('loads scorecard and squads when available and survives one of them failing', async () => {
    mockFetch({
      match_info: () => ok(info({ fantasyEnabled: true })),
      match_scorecard: () => ok({ status: 'success', data: { scorecard: [{ inning: 'India Inning 1', batting: [{ batsman: { name: 'A' }, r: 1, b: 1 }], bowling: [] }] } }),
      match_squad: () => ({ ok: false, status: 500, json: async () => ({}) }),
    })
    const detail = await loadMatchDetail('cricapi:m1', { force: true })
    expect(detail.scorecard).toHaveLength(1)
    expect(detail.squads).toBeNull()
  })

  it('turns an exhausted quota into a readable error and keeps the last copy when one exists', async () => {
    mockFetch({ match_info: () => ok({ status: 'failure', reason: 'Hits today exceeded hits limit' }) })
    await expect(loadMatchDetail('cricapi:other', { force: true })).rejects.toMatchObject({ code: 'QUOTA' })

    mockFetch({ match_info: () => ok(info()) })
    await loadMatchDetail('cricapi:m1', { force: true })
    mockFetch({ match_info: () => ok({ status: 'failure', reason: 'Hits today exceeded hits limit' }) })
    const again = await loadMatchDetail('cricapi:m1', { force: true })
    expect(again.stale).toBe(true)
    expect(again.match.name).toBe('India vs Australia, 1st T20I')
  })

  it('rejects ids it cannot route and reports unknown matches', async () => {
    await expect(loadMatchDetail('garbage', { force: true })).rejects.toMatchObject({ code: 'NOT_FOUND' })
    mockFetch({ 'lookupevent.php': () => ok({ events: null }) })
    await expect(loadMatchDetail('sportsdb:1', { force: true })).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })
})
