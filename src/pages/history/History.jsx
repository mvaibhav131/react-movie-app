import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import toast from 'react-hot-toast'
import { IoClose } from 'react-icons/io5'
import { clearHistory, removeFromHistory } from '../../store/librarySlice'
import { selectHistory, selectIsLoggedIn } from '../../store/selectors'
import { describeWatchedDay } from '../../utils/dates'
import useDocumentTitle from '../../hooks/useDocumentTitle'
import ConfirmButton from '../../components/confirmButton/ConfirmButton'
import ContentWrapper from '../../components/contentWrapper/ContentWrapper'
import PageHeader from '../../components/pageHeader/PageHeader'
import MovieCard from '../../components/movieCard/MovieCard'
import SignInPrompt from '../../components/signInPrompt/SignInPrompt'
import { EmptyState } from '../../components/states/States'
import '../../components/titleGrid/style.scss'
import '../myList/style.scss'

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'movie', label: 'Movies' },
  { value: 'tv', label: 'TV Shows' },
]

const describe = (entry) => {
  const episode = entry.title.mediaType === 'tv' && entry.season != null && entry.episode != null ? `S${entry.season} E${entry.episode}` : ''
  return [describeWatchedDay(entry.watchedAt), episode].filter(Boolean).join(' · ')
}

/** Everything the signed-in viewer has watched, newest first. Favourites are a separate list. */
const History = () => {
  useDocumentTitle('Watch history')
  const isLoggedIn = useSelector(selectIsLoggedIn)
  const history = useSelector(selectHistory)
  const dispatch = useDispatch()
  const [filter, setFilter] = useState('all')

  const visible = useMemo(() => history.filter((entry) => filter === 'all' || entry.title.mediaType === filter), [history, filter])

  if (!isLoggedIn) {
    return (
      <div className="pageBody">
        <PageHeader title="Watch history" />
        <ContentWrapper>
          <SignInPrompt title="Sign in to see your Watch history" message="Watch history is kept on your account, so sign in to see what you have watched." />
        </ContentWrapper>
      </div>
    )
  }

  return (
    <div className="pageBody">
      <PageHeader title="Watch history" intro={history.length ? `${history.length} ${history.length === 1 ? 'title' : 'titles'} you have watched on this account.` : undefined}>
        {history.length > 0 && (
          <div className="myList__controls">
            <div className="chipRow" role="group" aria-label="Show">
              {FILTERS.map((f) => (
                <button key={f.value} type="button" className="chip" aria-pressed={filter === f.value} onClick={() => setFilter(f.value)}>
                  {f.label}
                </button>
              ))}
            </div>
            <ConfirmButton
              label="Clear history"
              onConfirm={() => {
                dispatch(clearHistory())
                toast.success('Watch history cleared')
              }}
            />
          </div>
        )}
      </PageHeader>
      <ContentWrapper>
        {history.length === 0 ? (
          <EmptyState
            title="Nothing watched yet"
            message="Titles you play while signed in show up here."
            action={
              <Link to="/movies" className="btn btn--primary">
                Browse movies
              </Link>
            }
          />
        ) : visible.length === 0 ? (
          <EmptyState title={`No ${filter === 'movie' ? 'movies' : 'shows'} watched yet`} message="Switch the filter to see everything you have watched." />
        ) : (
          <div className="titleGrid">
            {visible.map((entry) => (
              <div key={entry.key} className="myList__item">
                <MovieCard data={entry.title} subtitle={describe(entry)} progress={entry.completed ? 0 : entry.percent} showRating={false} showList={false} />
                <button type="button" className="myList__remove" aria-label={`Remove ${entry.title.title} from Watch history`} onClick={() => dispatch(removeFromHistory(entry.key))}>
                  <IoClose />
                </button>
              </div>
            ))}
          </div>
        )}
      </ContentWrapper>
    </div>
  )
}

export default History
