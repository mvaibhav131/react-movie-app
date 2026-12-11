import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { store } from './store'
import { loginSuccess, logoutUser } from './authSlice'
import { saveProgress } from './librarySlice'
import { applyAuthIntent } from '../utils/authIntent'

const movie = { id: 1, mediaType: 'movie', title: 'One', poster_path: '/p.jpg', release_date: '2026-01-01' }
const userA = { id: 'user-a', name: 'Asha', email: 'asha@example.com' }
const userB = { id: 'user-b', name: 'Bala', email: 'bala@example.com' }

// The store debounces its writes with a timer; keep it fake so nothing fires after the test run.
beforeAll(() => vi.useFakeTimers())
afterAll(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
})

describe('account libraries', () => {
  it('sends a favourite replayed right after sign-in to that account and keeps it when signing out at once', () => {
    expect(store.getState().library.owner).toBe('guest')

    store.dispatch(loginSuccess(userA))
    expect(applyAuthIntent(store.dispatch, { type: 'favorite', title: movie })).toBe('Added "One" to Favourites')
    expect(store.getState().library.owner).toBe('user-a')
    expect(store.getState().library.myList).toHaveLength(1)

    // Signing out before the debounced write fires must not lose the favourite.
    store.dispatch(logoutUser())
    expect(store.getState().library.owner).toBe('guest')
    expect(store.getState().library.myList).toEqual([])
    expect(JSON.parse(localStorage.getItem('vmflix:v1:user-a')).myList).toHaveLength(1)

    store.dispatch(loginSuccess(userB))
    expect(store.getState().library.myList).toEqual([])
    store.dispatch(loginSuccess(userA))
    expect(store.getState().library.myList.map((t) => t.id)).toEqual([1])
  })

  it('keeps watch history per account', () => {
    store.dispatch(loginSuccess(userB))
    store.dispatch(saveProgress({ title: movie, position: 600, duration: 7200 }))
    expect(store.getState().library.history).toHaveLength(1)

    store.dispatch(loginSuccess(userA))
    expect(store.getState().library.history).toEqual([])

    store.dispatch(logoutUser())
    expect(store.getState().library.history).toEqual([])
    store.dispatch(loginSuccess(userB))
    expect(store.getState().library.history.map((h) => h.key)).toEqual(['movie:1'])
    store.dispatch(logoutUser())
  })
})
