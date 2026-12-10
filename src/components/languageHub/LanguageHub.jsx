import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { IoClose, IoSearchOutline } from 'react-icons/io5'
import { GENRE } from '../../config/languages'
import { discoverAcrossLanguages, discoverTitles, recentWindow, searchWithinLanguage } from '../../services/discover'
import { freeMovieToTitle, listHindiDubbed } from '../../services/freeMovies'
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

// Films with a confirmed Hindi-dub upload on an official YouTube channel (TMDB doesn't say which films are dubbed).
const DUBBED_TAB = { id: 'dubbed', label: 'Hindi dub on YouTube', sort: 'latest' }
const DUBBED_PAGE_SIZE = 24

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

/**
 * Movies of one original language (or several, merged): tabs (latest / trending / popular / classics / upcoming),
 * genre chips and a search that only returns titles in those languages. With `dubbedTab` an extra tab lists the
 * films that have a confirmed Hindi dub on an official YouTube channel. State lives in the URL.
 */
const LanguageHub = ({ language, languages, label, dubbedTab = false }) => {
  const [params, setParams] = useSearchParams()
  // `languages` lists several original languages to merge into one hub (for example all South Indian ones).
  const codes = useMemo(() => languages || [language], [language, languages])
  const codeKey = codes.join(',')
  const tabs = dubbedTab ? [...TABS, DUBBED_TAB] : TABS
  const tab = tabs.find((t) => t.id === params.get('tab')) || tabs[0]
  const dubbed = tab.id === DUBBED_TAB.id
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

  // On the Hindi-dub tab the search box filters that list instead of searching TMDB.
  const searching = urlQuery.length >= 2 && !dubbed

  const search = useAsync((signal) => searchWithinLanguage(urlQuery, codes, { signal }), [urlQuery, codeKey], { enabled: searching })
  const searchItems = useMemo(
    () => (genres.length ? (search.data || []).filter((t) => t.genreIds.some((g) => genres.includes(g))) : search.data || []),
    [search.data, genres]
  )

  const dubbedIds = useAsync(async () => new Set((await listHindiDubbed({ languages: codes })).map((m) => m.id)), [codeKey], { enabled: dubbedTab })
  const renderBadge = dubbedTab ? (item) => (dubbedIds.data?.has(item.id) ? 'Hindi dub' : undefined) : undefined

  const fetchPage = useCallback(
    async (page, signal) => {
      if (dubbed) {
        const all = await listHindiDubbed({ languages: codes, query: urlQuery })
        return {
          results: all.slice((page - 1) * DUBBED_PAGE_SIZE, page * DUBBED_PAGE_SIZE).map(freeMovieToTitle).filter(Boolean),
          totalPages: Math.max(1, Math.ceil(all.length / DUBBED_PAGE_SIZE)),
        }
      }
      const extra = typeof tab.query === 'function' ? tab.query() : tab.query
      const options = { mediaType: 'movie', genres, sort: tab.sort === 'year_asc' ? 'popularity' : tab.sort, page, ...extra }
      return codes.length > 1 ? discoverAcrossLanguages(codes, options, { signal }) : discoverTitles({ ...options, language: codes[0] }, { signal })
    },
    // codeKey and genreKey stand in for the codes and genres arrays
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [codeKey, tab, genreKey, dubbed ? urlQuery : '']
  )
  const list = useInfiniteTitles(fetchPage, [codeKey, tab.id, genreKey, dubbed ? urlQuery : ''], { sort: tab.sort, enabled: !searching })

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

      {!dubbed && (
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
            <TitleGrid items={searchItems} hasMore={false} endpoint="movie" renderBadge={renderBadge} />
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
                update({ tab: id === 'latest' ? '' : id })
              }}
            />
          </div>
          <TitleGrid
            {...list}
            endpoint="movie"
            renderBadge={dubbed ? () => 'Hindi dub' : renderBadge}
            emptyTitle={dubbed ? 'No Hindi dubs here yet' : `No ${label} movies here yet`}
            emptyMessage={dubbed ? 'Try clearing the search. New dubs appear whenever the YouTube movie index is refreshed.' : genres.length ? 'Try removing a genre filter.' : 'Check back soon.'}
          />
        </>
      )}
    </ContentWrapper>
  )
}

export default LanguageHub
