import { describe, expect, it, vi } from 'vitest'
import { applyAuthIntent, safeReturnPath, sanitizeIntent } from './authIntent'

const title = { id: 7, mediaType: 'movie', title: 'Seven', posterPath: '/p.jpg', overview: 'long text that is not stored' }

describe('sanitizeIntent', () => {
  it('keeps a compact title and rejects anything that is not a movie or show', () => {
    const intent = sanitizeIntent({ type: 'favorite', title })
    expect(intent.title).toMatchObject({ id: 7, mediaType: 'movie', title: 'Seven' })
    expect(intent.title.overview).toBeUndefined()
    expect(sanitizeIntent({ type: 'favorite', title: { id: 1, mediaType: 'person' } })).toBeNull()
    expect(sanitizeIntent({ type: 'favorite', title: 'Seven' })).toBeNull()
  })

  it('rebuilds a song from known fields only and rejects unknown intents', () => {
    const intent = sanitizeIntent({ type: 'favoriteTrack', track: { id: 'abc', title: 'Song', artist: 'A', admin: true } })
    expect(intent.track).toEqual({ id: 'abc', title: 'Song', artist: 'A', channel: '', thumbnail: '', duration: 0 })
    expect(sanitizeIntent({ type: 'favoriteTrack', track: { id: 5, title: 'Song' } })).toBeNull()
    expect(sanitizeIntent({ type: 'deleteAccount' })).toBeNull()
    expect(sanitizeIntent(null)).toBeNull()
  })
})

describe('applyAuthIntent', () => {
  it('replays the favourite the guest attempted and says what was added', () => {
    const dispatch = vi.fn()
    expect(applyAuthIntent(dispatch, { type: 'favorite', title })).toBe('Added "Seven" to Favourites')
    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(dispatch.mock.calls[0][0]).toMatchObject({ type: 'library/addToMyList', payload: { id: 7 } })
  })

  it('does nothing without a valid intent', () => {
    const dispatch = vi.fn()
    expect(applyAuthIntent(dispatch, undefined)).toBeNull()
    expect(applyAuthIntent(dispatch, { type: 'nope' })).toBeNull()
    expect(dispatch).not.toHaveBeenCalled()
  })
})

describe('safeReturnPath', () => {
  it('only returns same-site paths', () => {
    expect(safeReturnPath('/movie/7?x=1')).toBe('/movie/7?x=1')
    expect(safeReturnPath('//evil.example')).toBe('/')
    expect(safeReturnPath('/\\evil.example')).toBe('/')
    expect(safeReturnPath('https://evil.example')).toBe('/')
    expect(safeReturnPath(undefined)).toBe('/')
  })
})
