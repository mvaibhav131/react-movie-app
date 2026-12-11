import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { IoClose, IoSearchOutline } from 'react-icons/io5'
import { GENRE } from '../../config/languages'
import { discoverTitles, recentWindow, searchWithinLanguage } from '../../services/discover'
import { freeMovieToTitle, listFreeMovies } from '../../services/freeMovies'
import { listHindiDubbedTitles } from '../../services/hindiDubs'
import useAsync from '../../hooks/useAsync'
import useDebouncedValue from '../../hooks/useDebouncedValue'
import useInfiniteTitles from '../../hooks/useInfiniteTitles'
import ContentWrapper from '../contentWrapper/ContentWrapper'
import SwitchTab from '../switchTabs/SwitchTab'
import TitleGrid from '../titleGrid/TitleGrid'
import { EmptyState, ErrorState } from '../states/States'
import './style.scss'

const TABS = [
  { id: 'latest', label: 'Latest', sort: 'latest', query: { minVotes: 1 } },
  { id: 'trending', label: 'Trending', sort: 'popularity', query: () => ({ since: recentWindow(180), minVotes: 1 }) },
  { id: 'popular', label: 'Popular', sort: 'popularity', query: { minVotes: 5 } },
  { id: 'classics', label: 'Classics', sort: 'rating', query: { until: '1999-12-31', minVotes: 3 } },
  { id: 'upcoming', label: 'Coming soon', sort: 'year_asc', query: { upcoming: true } },
]

// These two lists come from the app's own data instead of TMDB discover.
const FREE_TAB = { id: 'free', label: 'Free on YouTube' }
const DUB_TAB = { id: 'dub', label: 'Has Hindi dub' }
const NOTES = {
  free: 'Full films from official YouTube channels. They play here.',
}
const PAGE_SIZE = 24

const GENRES = [
  { id: GENRE.comedy, name: 'Comedy' },
  { id: GENRE.drama, name: 'Drama' },
  { id: GENRE.romance, name: 'Romance' },
  { id: GENRE.thriller, name: 'Thriller' },
  { id: GENRE.action, name: 'Action' },
  { id: GENRE.family, name: 'Family' },
]

const parseIds = (value) =>
  (value || '')
    .split(',')
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0)

const paged = (titles, page) => ({ results: titles.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), totalPages: Math.max(1, Math.ceil(titles.length / PAGE_SIZE)) })

/**
 * Movies of one original language: tabs (latest / trending / popular / classics / upcoming), genre chips and a search that
 * only returns titles in that language. Films are sorted by the original language TMDB gives them, so a film dubbed into
 * another language stays in its own section.
 *   freeTab  adds "Free on YouTube": full films of this language from official channels, which play in the app.
 *   dubTab   adds "Has Hindi dub": films of this language with a Hindi dub (see services/hindiDubs).
 *   focus    keeps to theatrical releases with some votes, for languages such as English where unfiltered lists are mostly obscure.
 * State lives in the URL.
 */
const LanguageHub = ({ language, label, freeTab = false, dubTab = false, focus = false }) => {
  const [params, setParams] = useSearchParams()
  const tabs = useMemo(() => [...TABS, ...(freeTab ? [FREE_TAB] : []), ...(dubTab ? [DUB_TAB] : [])], [freeTab, dubTab])
  const tab = tabs.find((t) => t.id === params.get('tab')) || tabs[0]
  const free = tab.id === FREE_TAB.id
  const dub = tab.id === DUB_TAB.id
  const own = free || dub
  const genres = useMemo(() => parseIds(params.get('genre')), [params])
  const genreKey = genres.join(',')
  const urlQuery = params.get('q') || ''
  const [input, setInput] = useState(urlQuery)
  const debounced = useDebouncedValue(input.trim(), 350)

  const update = useCallback(
    (changes) => {
      const next = new URLSearchParams(params)
      Object.entries(changes).forEach(([key, value]) => {
        if (!value || (Array.isArray(value) && !value.length)) next.delete(key)
        else next.set(key, Array.isArray(value) ? value.join(',') : value)
      })
      setParams(next, { replace: true })
    },
    [params, setParams]
  )

  useEffect(() => {
    const wanted = debounced.length >= 2 ? debounced : ''
    if (wanted !== urlQuery) update({ q: wanted })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced])

  // The two own lists filter their own data; every other list searches TMDB within the language.
  const searching = urlQuery.length >= 2 && !own
  const ownQuery = own ? urlQuery : ''

  const search = useAsync((signal) => searchWithinLanguage(urlQuery, language, { signal }), [urlQuery, language], { enabled: searching })
  const searchItems = useMemo(
    () => (genres.length ? (search.data || []).filter((t) => t.genreIds.some((g) => genres.includes(g))) : search.data || []),
    [search.data, genres]
  )

  const fetchPage = useCallback(
    async (page, signal) => {
      if (free) {
        // Hindi dubs of other languages' films are not "Hindi" here: only films whose original language this is.
        const films = (await listFreeMovies({ language, query: ownQuery })).filter((m) => m.language === language)
        return paged(films.map(freeMovieToTitle).filter(Boolean), page)
      }
      if (dub) return paged(await listHindiDubbedTitles({ languages: [language], query: ownQuery, genres }), page)
      const extra = typeof tab.query === 'function' ? tab.query() : tab.query
      const options = { mediaType: 'movie', language, genres, sort: tab.sort === 'year_asc' ? 'popularity' : tab.sort, page, ...extra }
      if (focus && !extra.upcoming) Object.assign(options, { releaseType: '2|3', minVotes: Math.max(extra.minVotes ?? 1, 50) })
      return discoverTitles(options, { signal })
    },
    // genreKey stands in for the genres array
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [language, tab, focus, genreKey, ownQuery]
  )
  // Our own lists arrive already sorted; ordering them again would only scramble the pages.
  const list = useInfiniteTitles(fetchPage, [language, tab.id, focus, genreKey, ownQuery], { sort: own ? 'none' : tab.sort, enabled: !searching })

  // In "Has Hindi dub", every film opens with Hindi audio selected on its page.
  const renderTo = dub ? (item) => `/movie/${item.id}?audio=hi` : undefined
  const note = own ? NOTES[tab.id] : ''
  const filtered = !!(ownQuery || (!free && genres.length))

  return (
    <ContentWrapper className="langHub">
      <div className="langHub__search">
        <IoSearchOutline aria-hidden="true" />
        <input
          type="search"
          inputMode="search"
          enterKeyHint="search"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder={`Search ${label} movies`}
          aria-label={`Search ${label} movies`}
        />
        {input && (
          <button type="button" aria-label="Clear search" onClick={() => setInput('')}>
            <IoClose />
          </button>
        )}
      </div>

      {!free && (
        <div className="chipRow" role="group" aria-label="Genres">
          <button type="button" className="chip" aria-pressed={genres.length === 0} onClick={() => update({ genre: [] })}>
            All genres
          </button>
          {GENRES.map((g) => (
            <button
              key={g.id}
              type="button"
              className="chip"
              aria-pressed={genres.includes(g.id)}
              onClick={() => update({ genre: genres.includes(g.id) ? genres.filter((x) => x !== g.id) : [...genres, g.id] })}
            >
              {g.name}
            </button>
          ))}
        </div>
      )}

      {searching ? (
        <section aria-live="polite" className="langHub__results">
          <h2 className="langHub__heading">
            {label} results for &ldquo;{urlQuery}&rdquo;
          </h2>
          {search.loading ? (
            <TitleGrid items={[]} loading />
          ) : search.error ? (
            <ErrorState error={search.error} onRetry={search.reload} />
          ) : searchItems.length ? (
            <TitleGrid items={searchItems} hasMore={false} endpoint="movie" />
          ) : (
            <EmptyState title={`No ${label} movies match “${urlQuery}”`} message={`Only titles whose original language is ${label} are shown. Check the spelling or try a shorter name.`} />
          )}
        </section>
      ) : (
        <>
          <div className="langHub__tabs">
            <SwitchTab
              data={tabs.map((t) => t.label)}
              value={tab.label}
              label={`${label} movie lists`}
              onTabChange={(labelText) => {
                const id = tabs.find((t) => t.label === labelText).id
                update({ tab: id === tabs[0].id ? '' : id })
              }}
            />
          </div>
          {note && <p className="langHub__note">{note}</p>}
          <TitleGrid
            {...list}
            endpoint="movie"
            renderTo={renderTo}
            emptyTitle={`No ${label} movies here yet`}
            emptyMessage={filtered ? 'Try another genre, or clear the search.' : 'Check back soon.'}
          />
        </>
      )}
    </ContentWrapper>
  )
}

export default LanguageHub
