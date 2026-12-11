import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { IoRefresh } from 'react-icons/io5'
import { countByStatus } from '../../services/cricket/cricketService'
import { cricketVideosConfigured } from '../../services/cricket/officialVideos'
import useCricketBoard from '../../hooks/useCricketBoard'
import useDocumentTitle from '../../hooks/useDocumentTitle'
import useNow from '../../hooks/useNow'
import useOnlineStatus from '../../hooks/useOnlineStatus'
import ContentWrapper from '../../components/contentWrapper/ContentWrapper'
import PageHeader from '../../components/pageHeader/PageHeader'
import MatchCard from '../../components/matchCard/MatchCard'
import TabList from '../../components/tabList/TabList'
import CricketVideos from '../../components/cricketVideos/CricketVideos'
import { EmptyState, ErrorState } from '../../components/states/States'
import './style.scss'

const TABS = [
  { id: 'live', label: 'Live now', pick: (m) => m.status === 'live' || m.status === 'unknown' },
  { id: 'upcoming', label: 'Upcoming', pick: (m) => m.status === 'upcoming' },
  { id: 'results', label: 'Results', pick: (m) => m.status === 'completed' || m.status === 'postponed' },
]

const SOURCE_NAMES = { sportsdb: 'TheSportsDB', cricapi: 'CricAPI' }

const timeAgo = (ms, now) => {
  const minutes = Math.max(0, Math.round((now - ms) / 60000))
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  return `${Math.round(minutes / 60)} h ago`
}

const Live = () => {
  useDocumentTitle('Live Cricket')
  const { data, loading, error, refresh } = useCricketBoard()
  const [params, setParams] = useSearchParams()
  const now = useNow()
  const online = useOnlineStatus()
  const matches = useMemo(() => data?.matches || [], [data])
  const counts = useMemo(() => countByStatus(matches), [matches])

  // Open on the most useful tab: live matches, else upcoming fixtures, else results.
  const defaultTab = counts.live + counts.unknown > 0 ? 'live' : counts.upcoming > 0 ? 'upcoming' : matches.length ? 'results' : 'live'
  const tab = TABS.find((t) => t.id === params.get('tab')) || TABS.find((t) => t.id === defaultTab)
  const league = params.get('league') || ''

  const inTab = useMemo(() => matches.filter(tab.pick), [matches, tab])
  const leagues = useMemo(() => [...new Set(inTab.map((m) => m.league))], [inTab])
  const visible = league ? inTab.filter((m) => m.league === league) : inTab

  const select = (key, value) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    if (key === 'tab') next.delete('league')
    setParams(next, { replace: true })
  }

  const tabs = TABS.map((t) => ({ id: t.id, label: t.label, count: matches.filter(t.pick).length }))

  return (
    <div className="pageBody">
      <PageHeader
        eyebrow="Cricket"
        title="Live Cricket"
        intro="Scores, fixtures and results. Open a match for its details. Official highlights, replays and any live streams are below the matches."
      />
      <ContentWrapper className="livePage">
        <div className="livePage__bar">
          <TabList tabs={tabs} value={tab.id} onChange={(id) => select('tab', id)} label="Match status" idPrefix="live" />
          <div className="livePage__status">
            {data && (
              <span>
                Updated {timeAgo(data.updatedAt, now)} · {SOURCE_NAMES[data.source]}
              </span>
            )}
            <button type="button" className="btn btn--ghost btn--sm" onClick={refresh} disabled={loading || !online}>
              <IoRefresh className={loading ? 'isSpinning' : ''} /> Refresh
            </button>
          </div>
        </div>

        <p className="srOnly" role="status">
          {matches.length ? `${counts.live + counts.unknown} live, ${counts.upcoming} upcoming, ${counts.completed + counts.postponed} results` : ''}
        </p>

        {!online && (
          <p className="livePage__notice" role="status">
            You’re offline. Scores will update when your connection is back.
          </p>
        )}

        {data?.stale && online && (
          <p className="livePage__notice" role="status">
            Showing the last saved data because the live feed couldn&apos;t be reached right now.
          </p>
        )}

        {leagues.length > 1 && (
          <div className="chipRow" role="group" aria-label="Tournament">
            <button type="button" className="chip" aria-pressed={!league} onClick={() => select('league', '')}>
              All tournaments
            </button>
            {leagues.map((name) => (
              <button key={name} type="button" className="chip" aria-pressed={league === name} onClick={() => select('league', league === name ? '' : name)}>
                {name}
              </button>
            ))}
          </div>
        )}

        <section id="live-panel" role="tabpanel" aria-labelledby={`live-tab-${tab.id}`}>
          {loading && !data ? (
            <div className="livePage__grid" aria-busy="true">
              {[0, 1, 2].map((i) => (
                <div key={i} className="skeleton livePage__skeleton" />
              ))}
            </div>
          ) : error && !data ? (
            <ErrorState error={error} onRetry={refresh} title="Cricket data is unavailable" />
          ) : visible.length ? (
            <div className="livePage__grid">
              {visible.map((match) => (
                <MatchCard key={match.id} match={match} />
              ))}
            </div>
          ) : (
            <EmptyState
              title={tab.id === 'live' ? 'No match is confirmed live right now' : tab.id === 'upcoming' ? 'No upcoming fixtures found' : 'No recent results found'}
              message={
                tab.id === 'live'
                  ? 'Scores appear here when the data feed confirms a match in play.'
                  : 'The free score feed may not cover every tournament. Try refreshing later for updated fixtures and results.'
              }
              action={
                tab.id === 'live' && counts.upcoming > 0 ? (
                  <button type="button" className="btn btn--primary btn--sm" onClick={() => select('tab', 'upcoming')}>
                    See upcoming fixtures
                  </button>
                ) : null
              }
            />
          )}
        </section>

        {cricketVideosConfigured() && (
          <a className="livePage__jump" href="#cricket-videos">
            Official highlights, replays and live streams
          </a>
        )}
        <CricketVideos />
      </ContentWrapper>
    </div>
  )
}

export default Live
