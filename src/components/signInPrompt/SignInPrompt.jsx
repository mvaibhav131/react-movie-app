import { Link, useLocation } from 'react-router-dom'
import { IoLockClosedOutline } from 'react-icons/io5'
import { EmptyState } from '../states/States'
import './style.scss'

/** Shown in place of account-only pages (Favourites, Watch history) to guests. Sign-in returns them to the same page. */
const SignInPrompt = ({ title, message }) => {
  const { pathname, search } = useLocation()
  const state = { from: `${pathname}${search}` }
  return (
    <EmptyState
      icon={<IoLockClosedOutline />}
      title={title}
      message={message}
      action={
        <div className="signInPrompt__actions">
          <Link to="/login" state={state} className="btn btn--primary">
            Sign in
          </Link>
          <Link to="/register" state={state} className="btn btn--outline">
            Create account
          </Link>
        </div>
      }
    />
  )
}

export default SignInPrompt
