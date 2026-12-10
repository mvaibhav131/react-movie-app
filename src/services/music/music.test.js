import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { detectLanguage, loadChannelTracks, normalizeTrack, parseDuration, parseTitle, shapeCategory } from './musicService'
import { BHAKTI_CATEGORIES, MUSIC_CATEGORIES, MUSIC_CHANNELS, MUSIC_LANGUAGES, channelsFor, languageCategories } from '../../config/music'

describe('parseDuration', () => {
  it('converts ISO-8601 durations to seconds', () => {
    expect(parseDuration('PT4M12S')).toBe(252)
    expect(parseDuration('PT1H2M3S')).toBe(3723)
    expect(parseDuration('PT45S')).toBe(45)
    expect(parseDuration('P0D')).toBe(0)
    expect(parseDuration('nonsense')).toBe(0)
  })
})

describe('parseTitle', () => {
  it('splits label-style titles into song and a film / singer credit line', () => {
    expect(parseTitle('Tum Hi Ho (Full Video) | Aashiqui 2 | Arijit Singh | Mithoon', 'T-Series')).toEqual({ title: 'Tum Hi Ho', artist: 'Aashiqui 2 · Arijit Singh' })
  })

  it('never strips the word "Song" from a real title', () => {
    expect(parseTitle('Song | Singer', 'Label')).toEqual({ title: 'Song', artist: 'Singer' })
    expect(parseTitle('Love Song Full Video Song | Film', 'Label').title).toBe('Love Song')
  })

  it('strips tags and quality markers and falls back to the channel name', () => {
    expect(parseTitle('Kesariya [Official Video] 4K', 'Sony Music India')).toEqual({ title: 'Kesariya', artist: 'Sony Music India' })
    expect(parseTitle('', 'X').artist).toBe('X')
  })

  it('drops "From ..." prefixes in credits', () => {
    expect(parseTitle('Deva Deva | From Brahmastra | Arijit Singh', 'Saregama').artist).toBe('Brahmastra · Arijit Singh')
  })
})

describe('detectLanguage', () => {
  const south = ['tamil', 'telugu', 'kannada', 'malayalam']

  it('prefers the language the uploader declared', () => {
    expect(detectLanguage({ title: 'Song', defaultAudioLanguage: 'ml-IN' }, south)).toBe('malayalam')
    expect(detectLanguage({ title: 'Song', defaultLanguage: 'kn' }, south)).toBe('kannada')
  })

  it('ignores a declared language the label does not publish in', () => {
    expect(detectLanguage({ title: 'Kannada Song', defaultAudioLanguage: 'hi' }, south)).toBe('kannada')
  })

  it('reads the language name in the title, tags or description, and the script', () => {
    expect(detectLanguage({ title: 'Kaavaalaa | Tamil Lyrical' }, south)).toBe('tamil')
    expect(detectLanguage({ title: 'Song', tags: ['new telugu songs'] }, south)).toBe('telugu')
    expect(detectLanguage({ title: 'Song', description: 'Malayalam hit from the film' }, south)).toBe('malayalam')
    expect(detectLanguage({ title: 'ಕನ್ನಡ ಹಾಡು' }, south)).toBe('kannada')
  })

  it('returns nothing rather than guess, including on a tie', () => {
    expect(detectLanguage({ title: 'Plain Title' }, south)).toBe('')
    expect(detectLanguage({ title: 'Tamil and Telugu' }, south)).toBe('')
  })

  it('does not let late description boilerplate decide', () => {
    expect(detectLanguage({ title: 'Song', description: `${'x'.repeat(400)} Subscribe to our Telugu channel` }, south)).toBe('')
  })
})

describe('normalizeTrack', () => {
  it('builds a track from playlist item + video details', () => {
    const track = normalizeTrack(
      { contentDetails: { videoId: 'abc123', videoPublishedAt: '2026-10-10T10:00:00Z' }, snippet: { title: 'Song | Singer' } },
      { statistics: { viewCount: '1234567' }, contentDetails: { duration: 'PT3M30S' } },
      { name: 'Label', channelId: 'UC1', languages: ['hindi'], devotional: false }
    )
    expect(track).toMatchObject({ id: 'abc123', title: 'Song', artist: 'Singer', views: 1234567, duration: 210, languages: ['hindi'] })
    expect(track.thumbnail).toBe('https://i.ytimg.com/vi/abc123/mqdefault.jpg')
  })

  it('files a multi-language label’s songs under the language each one is in', () => {
    const label = { name: 'Zee Music South', channelId: 'UC2', languages: ['tamil', 'telugu', 'kannada', 'malayalam'] }
    const make = (title, snippet) => normalizeTrack({ contentDetails: { videoId: 'v1' }, snippet: { title } }, { snippet }, label).languages
    expect(make('Song A', { defaultAudioLanguage: 'kn' })).toEqual(['kannada'])
    expect(make('Song B | Malayalam', {})).toEqual(['malayalam'])
    expect(make('Song C', {})).toEqual([])
  })
})

describe('loadChannelTracks cache', () => {
  const channel = { name: 'Label', channelId: 'UCstale0000000000000000', playlistId: 'UUstale', languages: ['hindi'] }
  const key = 'vmflix:music:v2:UCstale0000000000000000'
  const cached = [{ id: 'old', title: 'Cached', languages: ['hindi'], publishedAt: '', views: 0 }]

  afterEach(() => {
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  it('answers from an expired cache immediately and refreshes it in the background', async () => {
    localStorage.setItem(key, JSON.stringify({ at: Date.now() - 10 * 3600 * 1000, tracks: cached }))
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ items: [] }) }))
    vi.stubGlobal('fetch', fetchMock)
    expect(await loadChannelTracks(channel)).toEqual(cached)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('shapeCategory', () => {
  const NOW = Date.parse('2026-10-18T00:00:00Z')
  const day = 86400000
  const track = (id, title, daysAgo, views, devotional = false) => ({ id, title, artist: 'A', devotional, publishedAt: new Date(NOW - daysAgo * day).toISOString(), views })

  beforeEach(() => vi.spyOn(Date, 'now').mockReturnValue(NOW))
  afterEach(() => vi.restoreAllMocks())

  const tracks = [track('1', 'Old Hit', 400, 9_000_000), track('2', 'Fresh Love Song', 2, 50_000), track('3', 'Party Remix', 5, 400_000), track('4', 'Newest', 1, 10)]

  it('orders "latest" categories by publish date and removes duplicates', () => {
    const out = shapeCategory({ sort: 'latest' }, [...tracks, tracks[0]])
    expect(out.map((t) => t.id)).toEqual(['4', '2', '3', '1'])
  })

  it('applies mood keywords and view ordering', () => {
    const romantic = MUSIC_CATEGORIES.find((c) => c.id === 'romantic')
    expect(shapeCategory(romantic, tracks).map((t) => t.id)).toEqual(['2'])
    const party = MUSIC_CATEGORIES.find((c) => c.id === 'party')
    expect(shapeCategory(party, tracks).map((t) => t.id)).toEqual(['3'])
  })

  it('limits "trending" to recent uploads and weighs views by age', () => {
    const trending = MUSIC_CATEGORIES.find((c) => c.id === 'trending')
    expect(shapeCategory(trending, tracks).map((t) => t.id)).toEqual(['3', '2', '4'])
  })

  it('keeps devotional-label songs and keyword matches in a Bhakti shelf, and honours a category limit', () => {
    const mixed = [track('a', 'Hanuman Chalisa', 3, 10), track('b', 'Plain Devotional Label Song', 2, 10, true), track('c', 'Party Remix', 1, 10)]
    const bhakti = languageCategories('marathi', 'Marathi').find((c) => c.id === 'bhakti-marathi')
    expect(shapeCategory(bhakti, mixed).map((t) => t.id)).toEqual(['b', 'a'])
    expect(shapeCategory({ sort: 'latest', limit: 1 }, mixed)).toHaveLength(1)
  })
})

describe('music configuration', () => {
  it('uses uploads playlists derived from verified channel ids', () => {
    MUSIC_CHANNELS.forEach((c) => {
      expect(c.channelId).toMatch(/^UC[\w-]{22}$/)
      expect(c.playlistId).toBe(`UU${c.channelId.slice(2)}`)
      expect(c.longFormPlaylistId).toBe(`UULF${c.channelId.slice(2)}`)
    })
  })

  it('has no duplicate channels', () => {
    expect(new Set(MUSIC_CHANNELS.map((c) => c.channelId)).size).toBe(MUSIC_CHANNELS.length)
    expect(new Set(MUSIC_CHANNELS.map((c) => c.id)).size).toBe(MUSIC_CHANNELS.length)
  })

  it('keeps at least one embeddable label per language so every language shelf can play in the app', () => {
    MUSIC_LANGUAGES.forEach((language) => {
      const channels = MUSIC_CHANNELS.filter((c) => c.languages.includes(language.id) && !c.devotional)
      expect(channels.some((c) => c.embed), language.id).toBe(true)
    })
  })

  it('gives Kannada and Malayalam their own labels, not only shared multi-language ones', () => {
    const regional = ['kannada', 'malayalam']
    regional.forEach((language) => {
      const own = MUSIC_CHANNELS.filter((c) => c.languages.length === 1 && c.languages[0] === language && !c.devotional && c.embed)
      expect(own.length, language).toBeGreaterThanOrEqual(2)
    })
  })

  it('keeps devotional labels out of song categories', () => {
    const songShelves = [...MUSIC_CATEGORIES.filter((c) => c.id !== 'devotional'), ...MUSIC_LANGUAGES.flatMap((l) => languageCategories(l.id, l.label).filter((c) => !c.id.startsWith('bhakti-')))]
    songShelves.forEach((category) => expect(channelsFor(category).some((c) => c.devotional), category.id).toBe(false))
  })

  it('feeds the Bhakti view from devotional labels only', () => {
    expect(BHAKTI_CATEGORIES.length).toBeGreaterThan(5)
    BHAKTI_CATEGORIES.forEach((category) => {
      const channels = channelsFor(category)
      expect(channels.length, category.id).toBeGreaterThan(0)
      expect(channels.every((c) => c.devotional), category.id).toBe(true)
    })
  })

  it('opens with the latest movie songs and builds one shelf set per language', () => {
    expect(MUSIC_CATEGORIES[0].id).toBe('latest-all')
    const shelves = languageCategories('kannada', 'Kannada')
    expect(shelves[0]).toMatchObject({ id: 'latest-kannada', sort: 'latest', languages: ['kannada'] })
    expect(new Set(shelves.map((c) => c.id)).size).toBe(shelves.length)
  })

  it('narrows channels by language', () => {
    const marathi = channelsFor({ languages: null }, 'marathi')
    expect(marathi.length).toBeGreaterThan(1)
    expect(marathi.every((c) => c.languages.includes('marathi'))).toBe(true)
  })
})
