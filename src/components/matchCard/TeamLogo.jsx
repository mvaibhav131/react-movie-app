import { useState } from 'react'
import './style.scss'

/** Team badge with a lettered fallback when there is no logo or it fails to load. */
const TeamLogo = ({ team, size = 36, className = '' }) => {
  const [broken, setBroken] = useState(false)
  const style = { width: size, height: size }
  if (!team.logo || broken) {
    return (
      <span className={`matchCard__logo matchCard__logo--fallback ${className}`.trim()} style={style} aria-hidden="true">
        {team.name.slice(0, 1)}
      </span>
    )
  }
  return <img className={`matchCard__logo ${className}`.trim()} style={style} src={team.logo} alt="" width={size} height={size} loading="lazy" onError={() => setBroken(true)} />
}

export default TeamLogo
