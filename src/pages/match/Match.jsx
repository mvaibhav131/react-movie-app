import { useMemo } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { IoArrowBack, IoLocationOutline, IoOpenOutline, IoRefresh, IoTimeOutline } from 'react-icons/io5'
import { peekBoardMatch } from '../../services/cricket/cricketService'
import { platformsFor } from '../../config/cricket'
import { describeMatchStart } from '../../utils/format'
import useCricketMatch from '../../hooks/useCricketMatch'
import useDocumentTitle from '../../hooks/useDocumentTitle'
import useNow from '../../hooks/useNow'
import useOnlineStatus from '../../hooks/useOnlineStatus'
import ContentWrapper from '../../components/contentWrapper/ContentWrapper'
import InningsScore from '../../components/matchCard/InningsScore'
import TeamLogo from '../../components/matchCard/TeamLogo'
import { BADGES } from '../../components/matchCard/badges'
import TabList from '../../components/tabList/TabList'
import { EmptyState, ErrorState } from '../../components/states/States'
import PageNotFound from '../404/PageNotFound'
import Scorecard from './Scorecard'
import Squads from './Squads'
import './style.scss'

const ID_PATTERN = /^(cricapi|sportsdb):[\w-]+$/
const FORMAT_LABELS = { t20: 'T20', odi: 'ODI', test: 'Test' }

const timeAgo = (ms, now) => {
  const minutes = Math.max(0, Math.round((now - ms) / 60000))
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  return `${Math.round(minutes / 60)} h ago`
}

const Header = ({ match }) => {
  const badge = BADGES[match.status] || BADGES.upcoming
  const note = match.status === 'upcoming' ? '' : match.result || match.statusText

  return (
    <header className="matchHead">
      <div className="matchHead__top">
        <span className="matchHead__league">
          {match.league}
          {FORMAT_LABELS[match.format] && FORMAT_LABELS[match.format] !== match.league ? ` · ${FORMAT_LABELS[match.format]}` : ''}
        </span>
        <span className={`badge ${badge.className}`}>
          {badge.dot && <i className="matchCard__dot" aria-hidden="true" />}
          {badge.text}
        </span>
      </div>

      <h1 className="srOnly">{match.name}</h1>
      <ul className="matchHead__teams">
        {match.teams.map((team) => (
          <li key={team.name} className={team.batting ? 'isBatting' : ''}>
            <TeamLogo team={team} size={44} />
            <span className="matchHead__name">
              {team.name}
              {team.batting && <span className="srOnly"> (batting)</span>}
            </span>
            <span className="matchHead__score">{team.innings?.length ? <InningsScore innings={team.innings} /> : team.score}</span>
          </li>
        ))}
      </ul>

      {match.summary && <p className="matchHead__summary">{match.summary}</p>}
      {note && <p className="matchHead__status">{note}</p>}
      {!note && match.status === 'unknown' && <p className="matchHead__hint">Live score isn’t available from the data feed.</p>}
      <p className="matchHead__meta">
        <IoTimeOutline aria-hidden="true" /> {describeMatchStart(match)}
      </p>
      {match.venue && (
        <p className="matchHead__meta">
          <IoLocationOutline aria-hidden="true" /> {match.venue}
        </p>
      )}
    </header>
  )
}

const Fact = ({ label, children }) =>
  children ? (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  ) : null

const Summary = ({ match, detail }) => {
  const { toss, about, source } = detail
  const platforms = match.status === 'completed' ? [] : platformsFor(match)
  const hasMore = detail.scorecard || detail.squads

  return (
    <div className="matchSummary">
      <dl className="matchSummary__facts">
        <Fact label="Format">{FORMAT_LABELS[match.format]}</Fact>
        <Fact label="Toss">{toss}</Fact>
        <Fact label="Venue">{[match.venue, about.location].filter(Boolean).join(' · ')}</Fact>
        <Fact label="Season">{[about.season, about.round].filter(Boolean).join(' · ')}</Fact>
        <Fact label="Note">{about.note}</Fact>
      </dl>

      {!hasMore && (
        <p className="matchSummary__note">
          {source === 'cricapi' ? 'A detailed scorecard and squads aren’t available for this match yet.' : 'The free score feed covers fixtures and results only, so there is no scorecard or squad for this match.'}
        </p>
      )}

      {platforms.length > 0 && (
        <section aria-labelledby="where-to-watch">
          <h2 id="where-to-watch">Where to watch</h2>
          <p className="matchSummary__note">Official broadcasters. What you can watch depends on your region.</p>
          <ul className="matchPage__platforms">
            {platforms.map((platform) => (
              <li key={platform.id}>
                <a href={platform.url} target="_blank" rel="noopener noreferrer">
                  <strong>{platform.name}</strong>
                  <small>{platform.region}</small>
                  <IoOpenOutline aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

const MatchView = ({ id }) => {
  const { data, loading, error, refresh } = useCricketMatch(id)
  const [params, setParams] = useSearchParams()
  const now = useNow()
  const online = useOnlineStatus()
  const placeholder = useMemo(() => peekBoardMatch(id), [id])
  const match = data?.match || placeholder
  useDocumentTitle(match ? match.name : 'Match')

  if (error?.code === 'NOT_FOUND' && !data) return <PageNotFound />

  const tabs = [{ id: 'summary', label: 'Summary' }]
  if (data?.scorecard) tabs.push({ id: 'scorecard', label: 'Scorecard' })
  if (data?.squads) tabs.push({ id: 'squads', label: 'Squads' })
  const tab = tabs.find((t) => t.id === params.get('tab')) || tabs[0]
  const selectTab = (next) => {
    const nextParams = new URLSearchParams(params)
    if (next === 'summary') nextParams.delete('tab')
    else nextParams.set('tab', next)
    setParams(nextParams, { replace: true })
  }

  return (
    <div className="pageBody">
      <ContentWrapper className="matchPage">
        <Link to="/live" className="matchPage__back">
          <IoArrowBack aria-hidden="true" /> Live Cricket
        </Link>

        {match ? <Header match={match} /> : loading ? <div className="skeleton matchPage__skeleton" aria-busy="true" /> : null}

        {error && !data && (
          <ErrorState error={error} onRetry={refresh} title="Couldn’t load this match" />
        )}

        {!online && (
          <p className="matchPage__notice" role="status">
            You’re offline. Details will update when your connection is back.
          </p>
        )}
        {data?.stale && online && (
          <p className="matchPage__notice" role="status">
            Showing the last saved details because the live feed couldn’t be reached right now.
          </p>
        )}

        {data && (
          <>
            <div className="matchPage__bar">
              {tabs.length > 1 ? <TabList tabs={tabs} value={tab.id} onChange={selectTab} label="Match sections" idPrefix="match" /> : <span />}
              <div className="matchPage__status">
                <span>Updated {timeAgo(data.updatedAt, now)}</span>
                <button type="button" className="btn btn--ghost btn--sm" onClick={refresh} disabled={loading || !online}>
                  <IoRefresh className={loading ? 'isSpinning' : ''} /> Refresh
                </button>
              </div>
            </div>

            <section id="match-panel" role={tabs.length > 1 ? 'tabpanel' : undefined} aria-labelledby={tabs.length > 1 ? `match-tab-${tab.id}` : undefined}>
              {tab.id === 'scorecard' ? (
                <Scorecard innings={data.scorecard} />
              ) : tab.id === 'squads' ? (
                <Squads squads={data.squads} />
              ) : (
                <Summary match={data.match} detail={data} />
              )}
            </section>
          </>
        )}

        {!match && !loading && !error && <EmptyState title="Match not found" message="This match isn’t available." />}
      </ContentWrapper>
    </div>
  )
}

const Match = () => {
  const { id = '' } = useParams()
  if (!ID_PATTERN.test(id)) return <PageNotFound />
  // Keyed so that opening another match starts from a clean state instead of showing the previous one.
  return <MatchView key={id} id={id} />
}

export default Match
