import { Link } from 'react-router-dom'
import { IoLocationOutline, IoTimeOutline } from 'react-icons/io5'
import { describeMatchStart } from '../../utils/format'
import InningsScore from './InningsScore'
import TeamLogo from './TeamLogo'
import { BADGES } from './badges'
import './style.scss'

/** One fixture, live match or result. The whole card opens the match page (scores, scorecard, squads). */
const MatchCard = ({ match, compact = false }) => {
  const badge = BADGES[match.status] || BADGES.upcoming
  const note = match.status === 'upcoming' ? '' : match.result || match.statusText

  return (
    <article className={`matchCard matchCard--${match.status} ${compact ? 'matchCard--compact' : ''}`}>
      <Link to={`/live/${encodeURIComponent(match.id)}`} className="matchCard__link">
        <header className="matchCard__head">
          <span className="matchCard__league">{match.league}</span>
          <span className={`badge ${badge.className}`}>
            {badge.dot && <i className="matchCard__dot" aria-hidden="true" />}
            {badge.text}
          </span>
        </header>

        <ul className="matchCard__teams" aria-label={match.name}>
          {match.teams.map((team) => (
            <li key={team.name} className={team.batting ? 'isBatting' : ''}>
              <TeamLogo team={team} />
              <span className="matchCard__name">
                {team.name}
                {team.batting && (
                  <>
                    <i className="matchCard__bat" aria-hidden="true" />
                    <span className="srOnly"> (batting)</span>
                  </>
                )}
              </span>
              {team.innings?.length ? (
                <span className="matchCard__score">
                  <InningsScore innings={team.innings} />
                </span>
              ) : (
                team.score && <strong className="matchCard__score">{team.score}</strong>
              )}
            </li>
          ))}
        </ul>

        {match.summary && <p className="matchCard__summary">{match.summary}</p>}
        {note && <p className="matchCard__result">{note}</p>}
        {!note && match.status === 'unknown' && <p className="matchCard__hint">Live score isn’t available from the data feed.</p>}
        {!note && match.status === 'completed' && <p className="matchCard__hint">Result isn’t available from the data feed.</p>}

        <p className="matchCard__meta">
          <IoTimeOutline aria-hidden="true" /> {describeMatchStart(match)}
        </p>
        {match.venue && !compact && (
          <p className="matchCard__meta">
            <IoLocationOutline aria-hidden="true" /> {match.venue}
          </p>
        )}
      </Link>
    </article>
  )
}

export default MatchCard
