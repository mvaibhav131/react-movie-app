import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { IoClose } from 'react-icons/io5'
import { removeFromMyList } from '../../store/librarySlice'
import { selectIsLoggedIn, selectMyList } from '../../store/selectors'
import useDocumentTitle from '../../hooks/useDocumentTitle'
import ContentWrapper from '../../components/contentWrapper/ContentWrapper'
import PageHeader from '../../components/pageHeader/PageHeader'
import MovieCard from '../../components/movieCard/MovieCard'
import SignInPrompt from '../../components/signInPrompt/SignInPrompt'
import { EmptyState } from '../../components/states/States'
import '../../components/titleGrid/style.scss'
import './style.scss'

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'movie', label: 'Movies' },
  { value: 'tv', label: 'TV Shows' },
]

const SORTS = {
  added: (a, b) => (b.addedAt || 0) - (a.addedAt || 0),
  title: (a, b) => a.title.localeCompare(b.title),
  year: (a, b) => (b.year || 0) - (a.year || 0),
}

const Section = ({ title, items, onRemove }) =>
  items.length ? (
    <section className="myList__section" aria-label={title}>
      <h2 className="myList__heading">
        {title} <span>{items.length}</span>
      </h2>
      <div className="titleGrid">
        {items.map((item) => (
          <div key={`${item.mediaType}:${item.id}`} className="myList__item">
            <MovieCard data={item} showList={false} />
            <button type="button" className="myList__remove" aria-label={`Remove ${item.title} from Favourites`} onClick={() => onRemove(item)}>
              <IoClose />
            </button>
          </div>
        ))}
      </div>
    </section>
  ) : null

/** Favourites: the titles the signed-in viewer chose to save. Watch history lives on its own page. */
const MyList = () => {
  useDocumentTitle('Favourites')
  const isLoggedIn = useSelector(selectIsLoggedIn)
  const list = useSelector(selectMyList)
  const dispatch = useDispatch()
  const [filter, setFilter] = useState('all')
  const [sort, setSort] = useState('added')

  const { movies, shows } = useMemo(() => {
    const sorted = [...list].sort(SORTS[sort])
    return { movies: sorted.filter((t) => t.mediaType === 'movie'), shows: sorted.filter((t) => t.mediaType === 'tv') }
  }, [list, sort])

  if (!isLoggedIn) {
    return (
      <div className="pageBody">
        <PageHeader title="Favourites" />
        <ContentWrapper>
          <SignInPrompt title="Sign in to see your Favourites" message="Favourites are saved to your account, so you need to sign in to add titles and see them here." />
        </ContentWrapper>
      </div>
    )
  }

  return (
    <div className="pageBody">
      <PageHeader title="Favourites" intro={list.length ? `${list.length} saved ${list.length === 1 ? 'title' : 'titles'} in your account on this device. What you have watched is in Watch history.` : undefined}>
        {list.length > 0 && (
          <div className="myList__controls">
            <div className="chipRow" role="group" aria-label="Show">
              {FILTERS.map((f) => (
                <button key={f.value} type="button" className="chip" aria-pressed={filter === f.value} onClick={() => setFilter(f.value)}>
                  {f.label}
                </button>
              ))}
            </div>
            <label className="myList__sort">
              <span className="srOnly">Sort by</span>
              <select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort Favourites">
                <option value="added">Recently added</option>
                <option value="title">Title A–Z</option>
                <option value="year">Release year</option>
              </select>
            </label>
          </div>
        )}
      </PageHeader>
      <ContentWrapper>
        {list.length === 0 ? (
          <EmptyState
            title="No favourites yet"
            message="Tap the heart on any movie or show to save it to your account."
            action={
              <Link to="/movies" className="btn btn--primary">
                Browse movies
              </Link>
            }
          />
        ) : (
          <>
            {filter !== 'tv' && <Section title="Movies" items={movies} onRemove={(item) => dispatch(removeFromMyList(item))} />}
            {filter !== 'movie' && <Section title="TV Shows" items={shows} onRemove={(item) => dispatch(removeFromMyList(item))} />}
            {((filter === 'movie' && !movies.length) || (filter === 'tv' && !shows.length)) && (
              <EmptyState title={`No ${filter === 'movie' ? 'movies' : 'shows'} saved yet`} message="Switch the filter to see everything in your Favourites." />
            )}
          </>
        )}
      </ContentWrapper>
    </div>
  )
}

export default MyList
