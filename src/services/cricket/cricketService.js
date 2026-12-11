import { CRICAPI_KEY, SPORTSDB_KEY } from '../../config/env'
import { local } from '../../utils/storage'
import { fetchWithTimeout } from '../../utils/http'
import { describeToss, normalizeScorecard, normalizeSquads, teamOfInning } from './scorecard'

/**
 * @typedef {Object} CricketInnings
 * @property {number} r
 * @property {number | null} w
 * @property {number | null} o
 *
 * @typedef {Object} CricketTeam
 * @property {string} name
 * @property {string} [short]
 * @property {string} [logo]
 * @property {string} [score]            e.g. "245/6 (80.2 ov)"
 * @property {CricketInnings[]} [innings]
 * @property {boolean} [batting]         true for the side currently batting in a live match
 *
 * @typedef {Object} CricketMatch
 * @property {string} id
 * @property {string} league
 * @property {string} name
 * @property {'t20' | 'odi' | 'test' | ''} format
 * @property {'live' | 'upcoming' | 'completed' | 'postponed' | 'unknown'} status
 * @property {string} statusText
 * @property {string} summary             run-rate / chase line for live limited-overs matches
 * @property {string | null} startTime   ISO instant (UTC) or null when unknown
 * @property {boolean} timeKnown
 * @property {CricketTeam[]} teams
 * @property {string} [venue]
 * @property {string} [result]
 */

const CACHE_KEY = 'vmflix:cricket:v3'
const SPORTSDB_BASE = `https://www.thesportsdb.com/api/v1/json/${SPORTSDB_KEY}`
const CRICAPI_BASE = 'https://api.cricapi.com/v1'
const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const SPORTSDB_WINDOW = { back: 2, forward: 5 }

export const dataSource = CRICAPI_KEY ? 'cricapi' : 'sportsdb'

/**
 * How long a cached board stays fresh. Matches in play refresh faster; CricAPI's daily quota and TheSportsDB's
 * per-minute limit set the floor.
 */
export const boardTtl = (matches = [], source = dataSource) => {
  const inPlay = matches.some((m) => m.status === 'live' || m.status === 'unknown')
  if (source === 'cricapi') return inPlay ? 3 * MINUTE : 10 * MINUTE
  return inPlay ? 5 * MINUTE : 15 * MINUTE
}

const cricketError = (message, code) => Object.assign(new Error(message), { code })

const isoDay = (date) => date.toISOString().slice(0, 10)

/* ── Shared helpers ───────────────────────────────────────────────── */

const FORMAT_TEST = /\btest\b|first.class|four.day|3.day|sheffield|shield|ranji|county/i
const FORMAT_ODI = /\bodi\b|one.day|list a|50.over/i
const FORMAT_T20 = /t20|twenty20|20.over|big bash|\bipl\b|premier league|the hundred/i

/** Best guess at the format from a tournament / match name. */
export const detectFormat = (text = '') => (FORMAT_TEST.test(text) ? 'test' : FORMAT_ODI.test(text) ? 'odi' : FORMAT_T20.test(text) ? 't20' : '')

/** How long after the scheduled start a match can plausibly still be in progress. */
const playWindowMs = (format) => (format === 'test' ? 5.5 * DAY : format === 'odi' ? 12 * HOUR : 6 * HOUR)

const MAX_OVERS = { t20: 20, odi: 50 }

/** 17.5 overs -> 107 balls */
export const oversToBalls = (overs) => {
  const n = Number(overs)
  if (!Number.isFinite(n) || n < 0) return 0
  const whole = Math.trunc(n)
  return whole * 6 + Math.min(5, Math.round((n - whole) * 10))
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

/**
 * Run-rate line for a limited-overs match in play: the current rate, and in a chase the runs and balls still needed
 * with the required rate. Returns '' when it cannot be worked out or the provider's own status already says it.
 */
export const describeRunRate = ({ format, status, score = [], statusText = '' }) => {
  const maxOvers = MAX_OVERS[format]
  if (!maxOvers || status !== 'live' || !score.length || score.length > 2) return ''
  const current = score[score.length - 1]
  const balls = oversToBalls(current.o)
  if (!balls) return ''
  const crr = ((current.r / balls) * 6).toFixed(2)
  if (score.length === 1) return `CRR ${crr}`

  if (teamOfInning(score[0].inning) === teamOfInning(current.inning) || /need|require|won|lead|trail/i.test(statusText)) return ''
  const need = score[0].r + 1 - current.r
  const left = maxOvers * 6 - balls
  if (need <= 0 || left <= 0 || current.w >= 10) return ''
  return `Need ${plural(need, 'run')} from ${plural(left, 'ball')} · RRR ${((need / left) * 6).toFixed(2)} · CRR ${crr}`
}

/** Provider status codes such as "NS" or "FT" mean nothing to a viewer; only real sentences are shown. */
export const readableStatus = (text) => {
  const value = (text || '').trim()
  return !value || /^[A-Za-z0-9]{1,4}$/.test(value) || /^not started$/i.test(value) ? '' : value
}

/* ── TheSportsDB ──────────────────────────────────────────────────── */

const FINISHED = /\b(ft|aet|finished|completed|ended|match finished|result)\b/i
const LIVE = /\b(live|in progress|1h|2h|ht|innings|break|stumps|lunch|tea)\b/i
const CANCELLED = /(postponed|cancel|abandon|no result)/i

export const normalizeSportsDbEvent = (event, now = Date.now()) => {
  const timeKnown = !!event.strTime && event.strTime !== '00:00:00'
  const stamp = event.strTimestamp || (event.dateEvent ? `${event.dateEvent}T${event.strTime || '00:00:00'}` : '')
  const parsed = stamp ? new Date(`${stamp.replace(/Z$/, '')}Z`) : null
  const startMs = parsed && !Number.isNaN(parsed.getTime()) ? parsed.getTime() : null
  const rawStatus = (event.strStatus || '').trim()
  const homeScore = event.intHomeScore ?? null
  const awayScore = event.intAwayScore ?? null
  const hasResult = !!event.strResult || (homeScore !== null && awayScore !== null)
  const format = detectFormat(`${event.strLeague || ''} ${event.strEvent || ''} ${event.strDescriptionEN || ''}`)

  let status
  if (CANCELLED.test(rawStatus) || event.strPostponed === 'yes') status = 'postponed'
  else if (FINISHED.test(rawStatus) || hasResult) status = 'completed'
  else if (LIVE.test(rawStatus)) status = 'live'
  // Without a kick-off time we only know the day, so a fixture dated today or later has not provably started.
  else if (!timeKnown && event.dateEvent && event.dateEvent >= isoDay(new Date(now))) status = 'upcoming'
  else if (startMs !== null && startMs > now) status = 'upcoming'
  // The free feed rarely reports live state: inside the plausible playing time the match may be on, after it the match is over.
  else if (startMs !== null && now - startMs <= playWindowMs(format)) status = 'unknown'
  else status = 'completed'

  const team = (side) => ({
    name: event[`str${side}Team`] || 'TBC',
    logo: event[`str${side}TeamBadge`] || undefined,
    score: event[`int${side}Score`] != null ? String(event[`int${side}Score`]) : undefined,
  })

  return {
    id: `sportsdb:${event.idEvent}`,
    league: event.strLeague || 'Cricket',
    name: event.strEvent || `${event.strHomeTeam} vs ${event.strAwayTeam}`,
    format,
    status,
    statusText: readableStatus(rawStatus),
    summary: '',
    startTime: startMs !== null ? new Date(startMs).toISOString() : null,
    timeKnown,
    teams: [team('Home'), team('Away')],
    venue: event.strVenue || undefined,
    result: event.strResult || undefined,
  }
}

const fetchSportsDb = async (signal) => {
  const today = Date.now()
  const days = []
  for (let offset = -SPORTSDB_WINDOW.back; offset <= SPORTSDB_WINDOW.forward; offset += 1) days.push(isoDay(new Date(today + offset * DAY)))

  const events = []
  let rateLimited = false
  let firstError = null
  // Two at a time keeps us well under the free tier's per-minute limit.
  for (let i = 0; i < days.length; i += 2) {
    const batch = await Promise.allSettled(
      days.slice(i, i + 2).map(async (day) => {
        const res = await fetchWithTimeout(`${SPORTSDB_BASE}/eventsday.php?d=${day}&s=Cricket`, { signal })
        if (res.status === 429) {
          rateLimited = true
          return []
        }
        if (!res.ok) throw cricketError('Fixtures could not be loaded right now.', 'HTTP')
        const data = await res.json().catch(() => ({}))
        return data?.events || []
      })
    )
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    batch.forEach((r) => {
      if (r.status === 'fulfilled') events.push(...r.value)
      else firstError ||= r.reason
    })
  }
  // An empty board caused by failed requests must surface as an error, not as "no matches".
  if (!events.length && rateLimited) throw cricketError('The free cricket data service is rate-limiting requests. Please try again in a minute.', 'RATE_LIMIT')
  if (!events.length && firstError) throw firstError
  const seen = new Set()
  return events.filter((e) => !seen.has(e.idEvent) && seen.add(e.idEvent)).map((e) => normalizeSportsDbEvent(e, today))
}

const sportsDbDetail = async (rawId, signal) => {
  const res = await fetchWithTimeout(`${SPORTSDB_BASE}/lookupevent.php?id=${encodeURIComponent(rawId)}`, { signal })
  if (res.status === 429) throw cricketError('The free cricket data service is rate-limiting requests. Please try again in a minute.', 'RATE_LIMIT')
  if (!res.ok) throw cricketError('This match could not be loaded right now.', 'HTTP')
  const event = (await res.json().catch(() => ({})))?.events?.[0]
  if (!event) throw cricketError('We could not find this match.', 'NOT_FOUND')
  return {
    match: normalizeSportsDbEvent(event),
    toss: '',
    scorecard: null,
    squads: null,
    about: {
      location: [event.strCity, event.strCountry].filter(Boolean).join(', '),
      season: event.strSeason || '',
      round: event.intRound ? `Match ${event.intRound}` : '',
      note: event.strDescriptionEN || '',
    },
  }
}


/* ── CricAPI (cricketdata.org) ─────────────────────────────────────── */

const inningsOf = (scores, teamName) =>
  scores
    .filter((s) => s?.inning && teamOfInning(s.inning).toLowerCase() === teamName.toLowerCase())
    .map((s) => ({ r: Number(s.r) || 0, w: s.w != null ? Number(s.w) : null, o: s.o != null ? Number(s.o) : null }))

const inningsText = (innings) => innings.map((i) => `${i.r}${i.w != null ? `/${i.w}` : ''}${i.o != null ? ` (${i.o} ov)` : ''}`).join(' & ') || undefined

const cricApiFormat = (matchType, name) => {
  const type = String(matchType || '').toLowerCase()
  if (type.startsWith('t20')) return 't20'
  if (type.startsWith('odi')) return 'odi'
  if (type === 'test') return 'test'
  return detectFormat(name)
}

export const normalizeCricApiMatch = (match) => {
  const info = match.teamInfo || []
  const names = match.teams?.length ? match.teams : info.map((t) => t.name)
  const startMs = match.dateTimeGMT ? new Date(`${match.dateTimeGMT.replace(/Z$/, '')}Z`).getTime() : null
  const ended = !!(match.matchEnded ?? match.matchWinner)
  const started = !!(match.matchStarted ?? ended)
  const status = ended ? 'completed' : started ? 'live' : CANCELLED.test(match.status || '') ? 'postponed' : 'upcoming'
  const scores = Array.isArray(match.score) ? match.score : []
  const format = cricApiFormat(match.matchType, match.name)
  const batting = status === 'live' && scores.length ? teamOfInning(scores[scores.length - 1].inning).toLowerCase() : ''
  return {
    id: `cricapi:${match.id}`,
    league: (match.matchType || 'Cricket').toUpperCase(),
    name: match.name,
    format,
    status,
    statusText: match.status || '',
    summary: describeRunRate({ format, status, score: scores, statusText: match.status || '' }),
    startTime: startMs && !Number.isNaN(startMs) ? new Date(startMs).toISOString() : null,
    timeKnown: !!match.dateTimeGMT,
    teams: names.slice(0, 2).map((name) => {
      const meta = info.find((t) => t.name === name)
      const innings = inningsOf(scores, name)
      return { name, short: meta?.shortname, logo: meta?.img, score: inningsText(innings), innings, batting: batting === name.toLowerCase() || undefined }
    }),
    venue: match.venue || undefined,
    result: ended ? match.status : undefined,
  }
}

const cricApi = async (endpoint, params, signal) => {
  const url = new URL(`${CRICAPI_BASE}/${endpoint}`)
  url.searchParams.set('apikey', CRICAPI_KEY)
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, String(value)))
  const res = await fetchWithTimeout(url, { signal })
  if (res.status === 429) throw cricketError('Too many requests to the cricket data service. Please try again in a minute.', 'RATE_LIMIT')
  if (!res.ok) throw cricketError('Live scores could not be loaded right now.', 'HTTP')
  const body = await res.json().catch(() => ({}))
  if (body.status !== 'success') {
    if (/hits|limit|quota|exceed/i.test(String(body.reason || ''))) throw cricketError('Today’s live-score limit has been reached. Scores will update again tomorrow.', 'QUOTA')
    throw cricketError('The cricket data service returned an error.', 'PROVIDER')
  }
  return body
}

const fetchCricApi = async (signal) => {
  const body = await cricApi('currentMatches', { offset: 0 }, signal)
  if (!Array.isArray(body.data)) throw cricketError('The cricket data service returned an unexpected response.', 'PROVIDER')
  return body.data.filter((m) => m.name).map(normalizeCricApiMatch)
}

const cricApiDetail = async (rawId, signal) => {
  const { data: info } = await cricApi('match_info', { id: rawId, offset: 0 }, signal)
  if (!info?.name) throw cricketError('We could not find this match.', 'NOT_FOUND')
  const detail = {
    match: normalizeCricApiMatch({ ...info, id: info.id || rawId }),
    toss: describeToss(info),
    scorecard: null,
    squads: null,
    about: { location: '', season: '', round: '', note: '' },
  }
  // Scorecard and squads are paid endpoints; the provider says per match whether they exist, so no quota is spent on the rest.
  if (info.fantasyEnabled === true) {
    const [card, squad] = await Promise.allSettled([cricApi('match_scorecard', { id: rawId, offset: 0 }, signal), cricApi('match_squad', { id: rawId, offset: 0 }, signal)])
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    if (card.status === 'fulfilled') detail.scorecard = normalizeScorecard(card.value.data)
    if (squad.status === 'fulfilled') detail.squads = normalizeSquads(squad.value.data)
  }
  if (!detail.scorecard?.length) detail.scorecard = null
  if (!detail.squads?.length) detail.squads = null
  return detail
}

/* ── Public API ───────────────────────────────────────────────────── */

const ORDER = { live: 0, unknown: 1, upcoming: 2, completed: 3, postponed: 4 }

export const sortMatches = (matches) =>
  [...matches].sort((a, b) => {
    if (ORDER[a.status] !== ORDER[b.status]) return ORDER[a.status] - ORDER[b.status]
    const ta = a.startTime ? Date.parse(a.startTime) : 0
    const tb = b.startTime ? Date.parse(b.startTime) : 0
    // Upcoming: soonest first. Everything else: most recent first.
    return a.status === 'upcoming' ? ta - tb : tb - ta
  })

/**
 * @returns {Promise<{ matches: CricketMatch[], source: string, updatedAt: number, stale: boolean }>}
 * Fresh results are cached; when the provider fails, the last cached board is returned with `stale: true`.
 */
export const loadCricketBoard = async ({ signal, force = false } = {}) => {
  const cached = local.read(CACHE_KEY)
  if (!force && cached && cached.source === dataSource && Date.now() - cached.updatedAt < boardTtl(cached.matches, cached.source)) return { ...cached, stale: false }
  try {
    const matches = sortMatches(CRICAPI_KEY ? await fetchCricApi(signal) : await fetchSportsDb(signal))
    const board = { matches, source: dataSource, updatedAt: Date.now() }
    local.write(CACHE_KEY, board)
    return { ...board, stale: false }
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    if (cached?.matches?.length) return { ...cached, stale: true, error }
    throw error
  }
}

export const countByStatus = (matches) =>
  matches.reduce((acc, m) => ({ ...acc, [m.status]: (acc[m.status] || 0) + 1 }), { live: 0, upcoming: 0, completed: 0, postponed: 0, unknown: 0 })

/* ── One match ────────────────────────────────────────────────────── */

const splitMatchId = (id) => {
  const at = String(id).indexOf(':')
  return at > 0 ? [id.slice(0, at), id.slice(at + 1)] : ['', String(id)]
}

/** A match already on the saved board, so its header can show instantly while the full details load. */
export const peekBoardMatch = (id) => local.read(CACHE_KEY)?.matches?.find((m) => m.id === id) || null

const detailCache = new Map()

const detailTtl = (match) => {
  if (match.status === 'live' || match.status === 'unknown') return dataSource === 'cricapi' ? 2 * MINUTE : 5 * MINUTE
  return match.status === 'upcoming' ? 10 * MINUTE : 30 * MINUTE
}

/**
 * Everything known about one match.
 * @returns {Promise<{ match: CricketMatch, toss: string, scorecard: import('./scorecard').Innings[] | null, squads: ReturnType<typeof normalizeSquads> | null, about: { location: string, season: string, round: string, note: string }, source: string, updatedAt: number, stale: boolean }>}
 * Scorecard and squads are only available through a paid CricAPI plan, so they are null for other providers. Failures keep the last loaded copy (`stale: true`).
 */
export const loadMatchDetail = async (id, { signal, force = false } = {}) => {
  const [source, rawId] = splitMatchId(id)
  const cached = detailCache.get(id)
  if (!force && cached && Date.now() - cached.updatedAt < detailTtl(cached.match)) return { ...cached, stale: false }
  try {
    let detail
    if (source === 'cricapi') {
      if (!CRICAPI_KEY) throw cricketError('Live data for this match is not available.', 'NO_SOURCE')
      detail = await cricApiDetail(rawId, signal)
    } else if (source === 'sportsdb') {
      detail = await sportsDbDetail(rawId, signal)
    } else {
      throw cricketError('We could not find this match.', 'NOT_FOUND')
    }
    const result = { ...detail, source, updatedAt: Date.now() }
    detailCache.set(id, result)
    return { ...result, stale: false }
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    if (cached) return { ...cached, stale: true, error }
    throw error
  }
}
