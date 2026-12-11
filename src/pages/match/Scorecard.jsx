import { useState } from 'react'

const show = (value) => (value == null ? '–' : value)
const fixed = (value) => (value == null ? '–' : Number.isInteger(value) ? value : value.toFixed(2))

const extrasText = ({ runs, byes, legByes, wides, noBalls, penalty }) => {
  const parts = [['b', byes], ['lb', legByes], ['w', wides], ['nb', noBalls], ['p', penalty]].filter(([, count]) => count)
  return `${show(runs)}${parts.length ? ` (${parts.map(([key, count]) => `${key} ${count}`).join(', ')})` : ''}`
}

const totalText = (total) => {
  if (!total || total.runs == null) return '–'
  const score = `${total.runs}${total.wickets != null && total.wickets < 10 ? `/${total.wickets}` : ''}`
  return [score, total.overs != null ? `(${total.overs} ov)` : '', total.runRate != null ? `RR ${fixed(total.runRate)}` : ''].filter(Boolean).join(' ')
}

const Innings = ({ innings }) => {
  const batted = innings.batting.filter((b) => b.state !== 'dnb')
  const didNotBat = innings.batting.filter((b) => b.state === 'dnb')

  return (
    <>
      {batted.length > 0 && (
        <div className="scoreTable" role="region" aria-label={`${innings.title} batting`} tabIndex={0}>
          <table>
            <caption className="srOnly">Batting, {innings.title}</caption>
            <thead>
              <tr>
                <th scope="col">Batter</th>
                <th scope="col">R</th>
                <th scope="col">B</th>
                <th scope="col">4s</th>
                <th scope="col">6s</th>
                <th scope="col">SR</th>
              </tr>
            </thead>
            <tbody>
              {batted.map((batter, index) => (
                <tr key={`${batter.name}-${index}`}>
                  <th scope="row">
                    <span className="scoreTable__name">{batter.name}</span>
                    <small>{batter.state === 'notout' ? 'not out' : batter.dismissal}</small>
                  </th>
                  <td className="scoreTable__runs">{show(batter.runs)}</td>
                  <td>{show(batter.balls)}</td>
                  <td>{show(batter.fours)}</td>
                  <td>{show(batter.sixes)}</td>
                  <td>{fixed(batter.strikeRate)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Extras</th>
                <td colSpan={5}>{extrasText(innings.extras)}</td>
              </tr>
              <tr>
                <th scope="row">Total</th>
                <td colSpan={5}>{totalText(innings.total)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      {didNotBat.length > 0 && (
        <p className="scorecard__dnb">
          <strong>Did not bat:</strong> {didNotBat.map((b) => b.name).join(', ')}
        </p>
      )}

      {innings.bowling.length > 0 && (
        <div className="scoreTable" role="region" aria-label={`${innings.title} bowling`} tabIndex={0}>
          <table>
            <caption className="srOnly">Bowling, {innings.title}</caption>
            <thead>
              <tr>
                <th scope="col">Bowler</th>
                <th scope="col">O</th>
                <th scope="col">M</th>
                <th scope="col">R</th>
                <th scope="col">W</th>
                <th scope="col">Eco</th>
              </tr>
            </thead>
            <tbody>
              {innings.bowling.map((bowler, index) => (
                <tr key={`${bowler.name}-${index}`}>
                  <th scope="row">
                    <span className="scoreTable__name">{bowler.name}</span>
                  </th>
                  <td>{show(bowler.overs)}</td>
                  <td>{show(bowler.maidens)}</td>
                  <td>{show(bowler.runs)}</td>
                  <td className="scoreTable__runs">{show(bowler.wickets)}</td>
                  <td>{fixed(bowler.economy)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

/** Batting and bowling tables, one innings at a time. */
const Scorecard = ({ innings }) => {
  const [index, setIndex] = useState(0)
  const current = innings[Math.min(index, innings.length - 1)]

  return (
    <div className="scorecard">
      {innings.length > 1 && (
        <div className="chipRow" role="group" aria-label="Innings">
          {innings.map((inning, i) => (
            <button key={`${inning.title}-${i}`} type="button" className="chip" aria-pressed={i === index} onClick={() => setIndex(i)}>
              {inning.title || `Innings ${i + 1}`}
            </button>
          ))}
        </div>
      )}
      <Innings innings={current} />
    </div>
  )
}

export default Scorecard
