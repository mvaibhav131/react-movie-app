import { useCallback, useRef } from 'react'
import useAsync from './useAsync'
import useAutoRefresh from './useAutoRefresh'
import { loadCricketBoard } from '../services/cricket/cricketService'

/** loadCricketBoard answers from its cache until the data is stale, so checking every minute costs no requests. */
const CHECK_MS = 60 * 1000

/** Cricket matches that refresh themselves while the tab is visible. Previous data stays on screen during a refresh. */
export default function useCricketBoard() {
  const forceNext = useRef(false)
  const state = useAsync(
    (signal) => {
      const force = forceNext.current
      forceNext.current = false
      return loadCricketBoard({ signal, force })
    },
    [],
    { keepPrevious: true }
  )
  const { reload } = state

  useAutoRefresh(reload, CHECK_MS)

  const refresh = useCallback(() => {
    forceNext.current = true
    reload()
  }, [reload])

  return { ...state, refresh }
}
