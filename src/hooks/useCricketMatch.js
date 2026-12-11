import { useCallback, useRef } from 'react'
import useAsync from './useAsync'
import useAutoRefresh from './useAutoRefresh'
import { loadMatchDetail } from '../services/cricket/cricketService'

const CHECK_MS = 60 * 1000

/**
 * One match's details, refreshed while the tab is visible (the service decides when its data is actually stale).
 * Remount with a new `key` per match: previous data is kept across refreshes, so a changed id would otherwise show the old match.
 */
export default function useCricketMatch(id) {
  const forceNext = useRef(false)
  const state = useAsync(
    (signal) => {
      const force = forceNext.current
      forceNext.current = false
      return loadMatchDetail(id, { signal, force })
    },
    [id],
    { enabled: !!id, keepPrevious: true }
  )
  const { reload } = state

  useAutoRefresh(reload, CHECK_MS, { enabled: !!id })

  const refresh = useCallback(() => {
    forceNext.current = true
    reload()
  }, [reload])

  return { ...state, refresh }
}
