import { useState } from 'react'

const initials = (name) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()

const Avatar = ({ player }) => {
  const [broken, setBroken] = useState(false)
  if (!player.image || broken) {
    return (
      <span className="squads__avatar" aria-hidden="true">
        {initials(player.name)}
      </span>
    )
  }
  return <img className="squads__avatar" src={player.image} alt="" width="40" height="40" loading="lazy" onError={() => setBroken(true)} />
}

/** Both teams' squads, as published for the match. */
const Squads = ({ squads }) => (
  <div className="squads">
    {squads.map((side) => (
      <section key={side.team} aria-labelledby={`squad-${side.team.replace(/\W+/g, '-')}`}>
        <h3 id={`squad-${side.team.replace(/\W+/g, '-')}`}>{side.team}</h3>
        <ul className="squads__list">
          {side.players.map((player, index) => (
            <li key={`${player.name}-${index}`}>
              <Avatar player={player} />
              <span>
                <strong>{player.name}</strong>
                <small>{[player.role, player.battingStyle].filter(Boolean).join(' · ')}</small>
              </span>
            </li>
          ))}
        </ul>
      </section>
    ))}
  </div>
)

export default Squads
