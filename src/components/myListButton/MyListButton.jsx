import { memo } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import toast from 'react-hot-toast'
import { IoHeart, IoHeartOutline } from 'react-icons/io5'
import { toggleMyList } from '../../store/librarySlice'
import { selectIsInList } from '../../store/selectors'
import { normalizeTitle, toStoredTitle } from '../../services/normalize'
import useRequireLogin from '../../hooks/useRequireLogin'
import './style.scss'

/**
 * Add / remove a title from Favourites. Guests are sent to sign in first, and the title is added to their account afterwards.
 * variant "card" = small round overlay button, "button" = labelled button, "icon" = round icon button.
 */
const MyListButton = memo(function MyListButton({ item, variant = 'button', className = '' }) {
  const dispatch = useDispatch()
  const requireLogin = useRequireLogin()
  const title = normalizeTitle(item)
  const inList = useSelector((state) => (title ? selectIsInList(state, title.mediaType, title.id) : false))
  if (!title) return null

  const onClick = (event) => {
    event.preventDefault()
    event.stopPropagation()
    const signedIn = requireLogin({
      notice: `Sign in to add "${title.title}" to your Favourites.`,
      intent: { type: 'favorite', title: toStoredTitle(title) },
    })
    if (!signedIn) return
    dispatch(toggleMyList(title))
    toast.success(inList ? `Removed "${title.title}" from Favourites` : `Added "${title.title}" to Favourites`, { id: `mylist-${title.mediaType}-${title.id}` })
  }

  const label = inList ? `Remove ${title.title} from Favourites` : `Add ${title.title} to Favourites`
  const Icon = inList ? IoHeart : IoHeartOutline

  if (variant === 'card') {
    return (
      <button type="button" className={`myListBtn myListBtn--card ${inList ? 'isActive' : ''} ${className}`} aria-label={label} aria-pressed={inList} onClick={onClick}>
        <Icon />
      </button>
    )
  }

  if (variant === 'icon') {
    return (
      <button type="button" className={`btn btn--glass btn--icon myListBtn ${inList ? 'isActive' : ''} ${className}`} aria-label={label} aria-pressed={inList} onClick={onClick}>
        <Icon />
      </button>
    )
  }

  return (
    <button type="button" className={`btn btn--glass myListBtn ${inList ? 'isActive' : ''} ${className}`} aria-pressed={inList} onClick={onClick}>
      <Icon />
      <span>{inList ? 'In Favourites' : 'Favourite'}</span>
    </button>
  )
})

export default MyListButton
