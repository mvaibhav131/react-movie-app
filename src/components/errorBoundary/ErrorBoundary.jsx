import { Component } from 'react'
import { IoAlertCircleOutline } from 'react-icons/io5'
import './style.scss'

const LOAD_FAILURE = /dynamically imported module|importing a module script|loading chunk|failed to fetch/i

/** A page whose code could not be downloaded is a connection problem, not a bug, and says so. */
const describe = (error) => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { title: 'You’re offline', message: 'This page isn’t saved on your device yet. Reconnect and try again; pages you have opened before still work.' }
  }
  if (LOAD_FAILURE.test(String(error?.message || ''))) {
    return { title: 'This page didn’t load', message: 'The connection looks weak. Check it and try again.' }
  }
  return { title: 'This page hit a problem', message: 'Something unexpected happened while showing this screen. Your data is safe.' }
}

/** Catches render errors in a route subtree; `resetKey` (e.g. the pathname) clears the error on navigation. */
export default class ErrorBoundary extends Component {
  state = { error: null, resetKey: this.props.resetKey }

  static getDerivedStateFromError(error) {
    return { error }
  }

  static getDerivedStateFromProps(props, state) {
    if (props.resetKey !== state.resetKey) return { error: null, resetKey: props.resetKey }
    return null
  }

  componentDidCatch(error, info) {
    console.error('Render error:', error, info?.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    const { title, message } = describe(this.state.error)
    return (
      <div className="errorBoundary" role="alert">
        <IoAlertCircleOutline aria-hidden="true" />
        <h2>{title}</h2>
        <p>{message}</p>
        <div className="errorBoundary__actions">
          <button type="button" className="btn btn--primary" onClick={() => window.location.reload()}>
            Reload page
          </button>
          <a className="btn btn--outline" href="/">
            Go to home
          </a>
        </div>
      </div>
    )
  }
}
