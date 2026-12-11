/**
 * Detailed scorecard and squads. CricAPI serves these from its "Fantasy" endpoints (paid plan), so every field is read defensively:
 * missing or malformed parts are skipped rather than breaking the page.
 *
 * @typedef {Object} Batter
 * @property {string} name
 * @property {'out' | 'notout' | 'dnb'} state
 * @property {string} dismissal      e.g. "c Pooran b Natarajan"
 * @property {number | null} runs
 * @property {number | null} balls
 * @property {number | null} fours
 * @property {number | null} sixes
 * @property {number | null} strikeRate
 *
 * @typedef {Object} Bowler
 * @property {string} name
 * @property {number | null} overs
 * @property {number | null} maidens
 * @property {number | null} runs
 * @property {number | null} wickets
 * @property {number | null} economy
 *
 * @typedef {Object} Innings
 * @property {string} title          e.g. "Kolkata Knight Riders Inning 1"
 * @property {string} team
 * @property {{ runs: number | null, wickets: number | null, overs: number | null, runRate: number | null } | null} total
 * @property {{ runs: number | null, byes: number | null, legByes: number | null, wides: number | null, noBalls: number | null, penalty: number | null }} extras
 * @property {Batter[]} batting
 * @property {Bowler[]} bowling
 */

const number = (value) => {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

const text = (value) => (typeof value === 'string' ? value.trim() : '')

const list = (value) => (Array.isArray(value) ? value : [])

/** "India Inning 2" -> "India" */
export const teamOfInning = (label) => text(label).replace(/\s+inning[s]?\s*\d*$/i, '')

const normalizeBatter = (row) => {
  const dismissal = text(row?.['dismissal-text']) || text(row?.dismissal)
  const runs = number(row?.r)
  const balls = number(row?.b)
  return {
    name: text(row?.batsman?.name) || 'Unknown',
    state: runs === null && balls === null ? 'dnb' : dismissal && !/^not out$/i.test(dismissal) ? 'out' : 'notout',
    dismissal: /^not out$/i.test(dismissal) ? '' : dismissal,
    runs,
    balls,
    fours: number(row?.['4s']),
    sixes: number(row?.['6s']),
    strikeRate: number(row?.sr),
  }
}

const normalizeBowler = (row) => ({
  name: text(row?.bowler?.name) || 'Unknown',
  overs: number(row?.o),
  maidens: number(row?.m),
  runs: number(row?.r),
  wickets: number(row?.w),
  economy: number(row?.eco),
})

/** @returns {Innings[]} innings that have at least one batting or bowling row, in match order */
export const normalizeScorecard = (data) =>
  list(data?.scorecard)
    .map((inning) => {
      const totals = inning?.totals
      const extras = inning?.extras || {}
      const title = text(inning?.inning)
      return {
        title,
        team: teamOfInning(title),
        total: totals ? { runs: number(totals.R), wickets: number(totals.W), overs: number(totals.O), runRate: number(totals.RR) } : null,
        extras: { runs: number(extras.r), byes: number(extras.b), legByes: number(extras.lb), wides: number(extras.w), noBalls: number(extras.nb), penalty: number(extras.p) },
        batting: list(inning?.batting).map(normalizeBatter),
        bowling: list(inning?.bowling).map(normalizeBowler),
      }
    })
    .filter((inning) => inning.batting.length || inning.bowling.length)

/** @returns {{ team: string, players: { name: string, role: string, battingStyle: string, bowlingStyle: string, image: string }[] }[]} */
export const normalizeSquads = (data) =>
  list(data)
    .map((side) => ({
      team: text(side?.teamName),
      players: list(side?.players)
        .map((player) => ({
          name: text(player?.name),
          role: text(player?.role),
          battingStyle: text(player?.battingStyle),
          bowlingStyle: text(player?.bowlingStyle),
          image: /^https:\/\//.test(text(player?.playerImg)) ? text(player.playerImg) : '',
        }))
        .filter((player) => player.name),
    }))
    .filter((side) => side.team && side.players.length)

/** "Sunrisers Hyderabad won the toss and chose to bowl" */
export const describeToss = (info) => {
  const winner = text(info?.tossWinner)
  if (!winner) return ''
  const choice = text(info?.tossChoice).toLowerCase()
  return choice === 'bat' || choice === 'bowl' ? `${winner} won the toss and chose to ${choice}` : `${winner} won the toss`
}
