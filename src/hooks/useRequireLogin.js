import { useCallback } from 'react'
import { useSelector } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { selectIsLoggedIn } from '../store/selectors'

/**
 * Returns `requireLogin({ notice, intent })`. It returns true when the viewer is signed in. Otherwise it sends them to the
 * sign-in page, which brings them back to the current page afterwards and replays `intent`, and returns false.
 */
export default function useRequireLogin() {
  const isLoggedIn = useSelector(selectIsLoggedIn)
  const navigate = useNavigate()

  return useCallback(
    ({ notice, intent } = {}) => {
      if (isLoggedIn) return true
      // Read at call time so every card does not re-render on each search-param change.
      const { pathname, search } = window.location
      navigate('/login', { state: { from: `${pathname}${search}`, notice, intent } })
      return false
    },
    [isLoggedIn, navigate]
  )
}
