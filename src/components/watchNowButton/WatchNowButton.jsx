import { Link } from 'react-router-dom'
import { IoPlay } from 'react-icons/io5'
import { watchNowUrl, watchPath } from '../../config/routes'

/**
 * "Watch Now" for any title. Titles that play inside this app (`playable`) open the in-app player; every other
 * title opens its player page on the VM Flix site. Renders nothing when there is nowhere to send the viewer.
 */
const WatchNowButton = ({ mediaType, id, playable = false, audio, className = 'btn btn--primary btn--lg', children = 'Watch Now' }) => {
  if (id == null) return null
  if (playable) {
    return (
      <Link to={watchPath(mediaType, id, { audio })} className={className}>
        <IoPlay /> {children}
      </Link>
    )
  }
  const href = watchNowUrl(mediaType, id, { audio })
  if (!href) return null
  return (
    <a href={href} className={className}>
      <IoPlay /> {children}
    </a>
  )
}

export default WatchNowButton
