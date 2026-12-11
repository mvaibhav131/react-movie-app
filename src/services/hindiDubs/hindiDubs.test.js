import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadFreeMovies } from '../freeMovies'
import { listHindiDubbedTitles, loadHindiDubs, sanitizeHindiDubIndex, selectHindiDubs } from './index'

const raw = {
  version: 1,
  generatedAt: '2026-12-11',
  yt: [{ id: 3, v: 1800, g: [28] }, { id: 4, v: 300, g: [35, 'x', 10749] }, { id: 'x', v: 1 }],
  movies: [
    // also an official YouTube dub (id 1), so it must be listed once
    { id: 1, t: 'Pushpa (TMDB)', p: '/a.jpg', d: '2021-12-17', l: 'te', r: 7, v: 2000, g: [28, 53], e: 'rel' },
    { id: 2, t: 'Maharaja', p: '/b.jpg', d: '2024-06-14', l: 'ta', r: 7.6, v: 1500, g: [53], e: 'tr' },
    { id: 5, t: 'Manjummel Boys', p: '/d.jpg', d: '2024-02-22', l: 'ml', r: 7.9, v: 1200, g: [53, 18], e: 'tr' },
    { id: 6, t: 'Unknown evidence', p: '/e.jpg', d: '2020-01-01', l: 'ta', e: 'maybe' },
    { id: 7, t: 'Bad date', p: '/f.jpg', d: 'soon', l: 'ta', e: 'rel' },
    { id: 8, t: '', p: '/g.jpg', d: '2020-01-01', l: 'ta', e: 'rel' },
  ],
}

const freeRaw = {
  version: 1,
  channels: ['Goldmines'],
  movies: [
    { id: 1, t: 'Pushpa', p: '/a2.jpg', d: '2021-12-17', l: 'te', r: 7.1, s: [['aaaaaaaaaaa', 0, 175, 'hi']] },
    { id: 3, t: 'Kantara (Hindi)', p: '/c.jpg', d: '2022-09-30', l: 'kn', r: 7.4, s: [['ccccccccccc', 0, 150, 'hi']] },
    { id: 4, t: 'Aarya 2', p: '/h.jpg', d: '2009-11-27', l: 'te', r: 6.9, s: [['hhhhhhhhhhh', 0, 160, 'hi']] },
    { id: 9, t: 'Tamil original upload', p: '/i.jpg', d: '2023-01-01', l: 'ta', r: 6, s: [['iiiiiiiiiii', 0, 130]] },
    { id: 10, t: 'Hollywood dub', p: '/j.jpg', d: '2023-01-01', l: 'en', r: 6, s: [['jjjjjjjjjjj', 0, 130, 'hi']] },
  ],
}

const index = sanitizeHindiDubIndex(raw)
const free = [
  { id: 1, title: 'Pushpa', posterPath: '/a2.jpg', releaseDate: '2021-12-17', language: 'te', rating: 7.1 },
  { id: 3, title: 'Kantara (Hindi)', posterPath: '/c.jpg', releaseDate: '2022-09-30', language: 'kn', rating: 7.4 },
  { id: 4, title: 'Aarya 2', posterPath: '/h.jpg', releaseDate: '2009-11-27', language: 'te', rating: 6.9 },
]
const ids = (list) => list.map((t) => t.id)

afterEach(() => vi.unstubAllGlobals())

describe('sanitizeHindiDubIndex', () => {
  it('keeps valid films and maps them to readable fields', () => {
    expect(index.generatedAt).toBe('2026-12-11')
    expect(ids(index.movies)).toEqual([1, 2, 5])
    expect(index.movies[1]).toEqual({ id: 2, title: 'Maharaja', posterPath: '/b.jpg', releaseDate: '2024-06-14', language: 'ta', rating: 7.6, voteCount: 1500, genreIds: [53], evidence: 'tr' })
    expect(index.yt).toEqual([{ id: 3, voteCount: 1800, genreIds: [28] }, { id: 4, voteCount: 300, genreIds: [35, 10749] }])
  })

  it('survives garbage', () => {
    for (const junk of [null, undefined, 'x', { movies: 'nope', yt: 5 }]) expect(sanitizeHindiDubIndex(junk)).toEqual({ generatedAt: '', movies: [], yt: [] })
  })
})

describe('selectHindiDubs', () => {
  it('lists each film once, newest first, and lets the YouTube upload win', () => {
    const titles = selectHindiDubs({ index, free })
    expect(ids(titles)).toEqual([2, 5, 3, 1, 4])
    expect(titles.map((t) => t.hindiDub)).toEqual(['tr', 'tr', 'yt', 'yt', 'yt'])
    expect(titles[3]).toMatchObject({ title: 'Pushpa', posterPath: '/a2.jpg', mediaType: 'movie', year: 2021, language: 'te', voteCount: 2000 })
  })

  it('keeps the films that play here apart from the ones that only TMDB knows', () => {
    expect(ids(selectHindiDubs({ index, free, source: 'free' }))).toEqual([3, 1, 4])
    expect(ids(selectHindiDubs({ index, free, source: 'other' }))).toEqual([2, 5])
    expect(selectHindiDubs({ index, free, source: 'other' }).every((t) => t.hindiDub !== 'yt')).toBe(true)
  })

  it('takes votes and genres for YouTube-only films from the index metadata', () => {
    const titles = selectHindiDubs({ index, free })
    expect(titles.find((t) => t.id === 3)).toMatchObject({ voteCount: 1800, genreIds: [28] })
    expect(titles.find((t) => t.id === 4)).toMatchObject({ voteCount: 300, genreIds: [35, 10749] })
    expect(selectHindiDubs({ index: { generatedAt: '', movies: [], yt: [] }, free })[0]).toMatchObject({ voteCount: 0, genreIds: [] })
  })

  it('sorts by votes for popular', () => {
    expect(ids(selectHindiDubs({ index, free, sort: 'popular' }))).toEqual([1, 3, 2, 5, 4])
  })

  it('filters by language, title, genre (any of) and source', () => {
    expect(ids(selectHindiDubs({ index, free, languages: ['kn', 'ml'] }))).toEqual([5, 3])
    expect(ids(selectHindiDubs({ index, free, query: '  MAHA ' }))).toEqual([2])
    expect(ids(selectHindiDubs({ index, free, genres: [53, 35] }))).toEqual([2, 5, 1, 4])
    expect(ids(selectHindiDubs({ index, free, source: 'free', languages: ['te'], genres: [35], query: 'aar' }))).toEqual([4])
    expect(selectHindiDubs({ index, free, query: 'zzz' })).toEqual([])
  })

  it('only covers the South Indian languages by default, and any language when asked', () => {
    const hollywood = { id: 10, title: 'Hollywood dub', posterPath: '/j.jpg', releaseDate: '2023-01-01', language: 'en', rating: 6 }
    expect(ids(selectHindiDubs({ index, free: [...free, hollywood] }))).not.toContain(10)
    expect(ids(selectHindiDubs({ index, free: [...free, hollywood], languages: ['en'] }))).toEqual([10])
  })
})

describe('listHindiDubbedTitles', () => {
  const stubFetch = (routes) =>
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        const body = Object.entries(routes).find(([name]) => String(url).includes(name))?.[1]
        return body ? { ok: true, json: async () => body } : { ok: false, status: 404 }
      })
    )

  it('merges the Hindi dub index with the official YouTube uploads', async () => {
    stubFetch({ 'hindi-dubbed': raw, 'free-movies': freeRaw })
    await Promise.all([loadHindiDubs({ force: true }), loadFreeMovies({ force: true })])
    expect(ids(await listHindiDubbedTitles({ languages: ['kn', 'te'], sort: 'popular' }))).toEqual([1, 3, 4])
    expect(ids(await listHindiDubbedTitles())).toEqual([2, 5, 3, 1, 4])
    expect((await listHindiDubbedTitles({ source: 'free' })).map((t) => t.hindiDub)).toEqual(['yt', 'yt', 'yt'])
    expect(ids(await listHindiDubbedTitles({ source: 'other' }))).toEqual([2, 5])
  })

  it('falls back to an empty index when the file cannot be loaded', async () => {
    stubFetch({})
    expect(await loadHindiDubs({ force: true })).toEqual({ generatedAt: '', movies: [], yt: [] })
  })
})
