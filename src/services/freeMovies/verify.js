/**
 * Guards against uploads that borrow a film's name but play something else.
 * Official film channels credit the cast in the title, so a person the title
 * names who is missing from the film's own cast and crew is strong evidence
 * that the upload is a different film.
 */
import { normalizeText } from '../../utils/url.js'
import { matchTitle } from './match.js'

// Parts of an upload title that never name a person.
const NOISE =
  /\b(?:full|free|official|original|remastered|hd|uhd|movie|movies|film|films|video|trailer|teaser|promo|song|songs|jukebox|lyrical|dubbed|dub|subtitle|subtitles|latest|new|superhit|blockbuster|classic|evergreen|comedy|action|romance|romantic|thriller|drama|horror|family|exclusive|premiere|highlights|cricket|live|part|chapter|season|episode|presented|presents|production|productions|entertainment|pictures|studio|studios|music|label|audio|hindi|marathi|tamil|telugu|kannada|malayalam|bhojpuri|punjabi|gujarati|bengali|odia|urdu|english|bollywood|hollywood|tollywood|kollywood|mollywood|sandalwood)\b/i
const SEPARATORS = /\s*[|,•·]\s*|\s+[–—~]\s+|\s+-\s+|\s*\/\s*|\s*:\s+|\s*&\s*/

/** Parts of an upload title that could be a person's name ("A, B & C" → ["A", "B", "C"]). */
export const personCandidates = (title) => {
  const seen = new Set()
  const out = []
  for (const part of String(title || '').replace(/[([{][^)\]}]*[)\]}]/g, ' ').split(SEPARATORS)) {
    const text = part.replace(/[…!?.]+$/g, '').trim()
    if (!text || text.length > 40 || /\d/.test(text) || NOISE.test(text)) continue
    const words = text.split(/\s+/)
    if (words.length > 4 || (words.length === 1 && text.length < 5)) continue
    if (!/^[\p{L}][\p{L}\s.'’-]*$/u.test(text)) continue
    const key = normalizeText(text)
    if (!key || seen.has(key)) continue
    seen.add(key)
    out.push(text)
  }
  return out.slice(0, 8)
}

/**
 * People the title names: each group is a candidate plus the TMDB people whose exact name
 * it is (best first). `searchPerson` returns TMDB person-search results; `blocked` names
 * (the channel, the film) are never treated as people. A single-word name must belong to a
 * reasonably known person, since common words match someone on TMDB.
 */
export const personsNamedInTitle = async (title, { filmTitle, searchPerson, blocked = [], maxGroups = 4 }) => {
  const blockedWords = new Set(blocked.flatMap((name) => normalizeText(name).split(' ')).filter(Boolean))
  const groups = []
  for (const candidate of personCandidates(title)) {
    const key = normalizeText(candidate)
    if (blockedWords.has(key) || matchTitle(candidate, { title: filmTitle })) continue
    const results = await searchPerson(candidate)
    const known = (results || [])
      .filter((p) => normalizeText(p.name) === key && (p.popularity || 0) >= (key.includes(' ') ? 0.5 : 5))
      .slice(0, 3)
    if (known.length) {
      groups.push({ candidate, people: known })
      if (groups.length >= maxGroups) break
    }
  }
  return groups
}

/** Groups whose people are all missing from the film's cast and crew. */
export const castContradictions = (groups, credits) => {
  const credited = new Set([...(credits?.cast || []), ...(credits?.crew || [])].map((p) => p.id))
  return (groups || []).filter((group) => !group.people.some((p) => credited.has(p.id)))
}
