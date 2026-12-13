import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../utils/api', () => ({ fetchData: vi.fn(), isAbortError: () => false }))

const { fetchData } = await import('../utils/api')
const { searchTitles } = await import('./discover')

const row = (id, title, date, extra = {}) => ({ id, title, release_date: date, popularity: 5, poster_path: '/p.jpg', media_type: 'movie', ...extra })

/** TMDB stand-in: `answers(path, params)` returns the result rows for a call. */
const tmdb = (answers) =>
  fetchData.mockImplementation(async (path, params) => {
    const results = answers(path, params) || []
    return { results, page: params.page || 1, total_pages: 1, total_results: results.length }
  })

beforeEach(() => {
  fetchData.mockReset()
})

describe('searchTitles', () => {
  it('only lists titles from the year that was typed after the name', async () => {
    tmdb((path, params) => {
      if (path === '/search/movie' && params.primary_release_year === 2025) return [row(1, 'Ghatak Returns', '2025-03-01'), row(2, 'Ghatak Old', '2024-12-31')]
      if (path === '/search/tv' && params.first_air_date_year === 2025) return [{ id: 3, name: 'Ghatak Show', first_air_date: '2025-05-05', popularity: 1, poster_path: '/s.jpg' }]
      return []
    })
    const { results } = await searchTitles('ghatak 2025')
    expect(results.map((t) => t.title).sort()).toEqual(['Ghatak Returns', 'Ghatak Show'])
    expect(results.every((t) => t.year === 2025)).toBe(true)
    expect(fetchData).toHaveBeenCalledWith('/search/movie', expect.objectContaining({ query: 'ghatak', primary_release_year: 2025 }), expect.anything())
    expect(fetchData).toHaveBeenCalledWith('/search/tv', expect.objectContaining({ query: 'ghatak', first_air_date_year: 2025 }), expect.anything())
  })

  it('finds a film that was typed with a wrong letter', async () => {
    tmdb((path, params) => (params.query === 'bahubali' ? [row(10, 'Bāhubali: The Beginning', '2015-07-10')] : []))
    const res = await searchTitles('bahibali')
    expect(res.results.map((t) => t.title)).toEqual(['Bāhubali: The Beginning'])
    expect(res.fuzzy).toBe(true)
  })

  it('keeps the year when a misspelt title also names a year', async () => {
    tmdb((path, params) => (params.query === 'bahubali' && params.primary_release_year === 2015 ? [row(10, 'Bāhubali: The Beginning', '2015-07-10')] : []))
    const res = await searchTitles('bahibali 2015')
    expect(res.results.map((t) => t.title)).toEqual(['Bāhubali: The Beginning'])
  })

  it('searches once when the typed text already has close matches', async () => {
    tmdb(() => [row(1, 'Ghatak', '1996-01-01'), row(2, 'Ghatak', '2006-01-01'), row(3, 'Ghatak Was Here', '2026-01-01')])
    const res = await searchTitles('ghatak')
    expect(fetchData).toHaveBeenCalledTimes(1)
    expect(res.fuzzy).toBe(false)
    expect(res.results).toHaveLength(3)
  })

  it('gives nothing for a year without matches, and does not guess on later pages', async () => {
    tmdb(() => [])
    expect((await searchTitles('ghatak 2025')).results).toEqual([])
    fetchData.mockClear()
    await searchTitles('ghatak', { page: 2 })
    expect(fetchData).toHaveBeenCalledTimes(1)
  })

  it('retries a year that matched nothing as part of the title', async () => {
    tmdb((path, params) => (params.query === 'tiger 2012' && !params.primary_release_year ? [row(7, 'Tiger 2012', '2012-01-01')] : []))
    expect((await searchTitles('tiger 2012')).results.map((t) => t.title)).toEqual(['Tiger 2012'])
  })
})
