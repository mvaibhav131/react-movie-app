/**
 * Official music-label channels. Channel ids were resolved from each channel page's canonical link, so every
 * track in the catalogue comes from the label's own YouTube channel and plays through YouTube's official embed.
 * `playlistId` is the channel's "uploads" playlist (the channel id with the leading "UC" replaced by "UU") and
 * `longFormPlaylistId` is the same list without Shorts ("UULF"), used by the keyless embed.
 * `embed: false` marks labels whose newest uploads showed "This video is unavailable" in YouTube's embedded player
 * when checked (the owner disables embedding). Those open on YouTube instead of playing in the app.
 */
const channel = (id, name, channelId, languages, extra = {}) => ({
  id,
  name,
  channelId,
  playlistId: `UU${channelId.slice(2)}`,
  longFormPlaylistId: `UULF${channelId.slice(2)}`,
  languages,
  embed: true,
  ...extra,
})

export const MUSIC_LANGUAGES = [
  { id: 'hindi', label: 'Hindi' },
  { id: 'marathi', label: 'Marathi' },
  { id: 'tamil', label: 'Tamil' },
  { id: 'telugu', label: 'Telugu' },
  { id: 'kannada', label: 'Kannada' },
  { id: 'malayalam', label: 'Malayalam' },
  { id: 'punjabi', label: 'Punjabi' },
]

export const MUSIC_CHANNELS = [
  channel('tseries', 'T-Series', 'UCq-Fj5jknLsUf-MWSy4_brA', ['hindi'], { embed: false }),
  channel('zeemusic', 'Zee Music Company', 'UCFFbwnve3yF62-tVXkTyHqg', ['hindi']),
  channel('sonyindia', 'Sony Music India', 'UC56gTxNs4f9xZ7Pa2i5xNzg', ['hindi']),
  channel('tips', 'Tips Official', 'UCJrDMFOdv1I2k8n9oK_V21w', ['hindi'], { embed: false }),
  channel('saregama', 'Saregama Music', 'UC_A7K2dXFsTMAciGmnNxy-Q', ['hindi']),
  channel('yrf', 'YRF', 'UCbTLwN10NoCU4WDzLf1JMOA', ['hindi']),

  channel('zeemarathi', 'Zee Music Marathi', 'UCf40kH47yvowumzzK9LVKKg', ['marathi']),
  channel('saregamamarathi', 'Saregama Marathi', 'UCJSX0gNr2U5lawLXE6IjRmA', ['marathi']),
  channel('timesmarathi', 'Times Music Marathi', 'UCz-iAABRK6sicPI2zskD9bg', ['marathi'], { embed: false }),
  channel('everest', 'Everest Marathi', 'UCe7UKRSJM6ITMfXX-CbET0w', ['marathi']),

  channel('thinkmusic', 'Think Music India', 'UCLbdVvreihwZRL6kwuEUYsA', ['tamil'], { embed: false }),
  channel('saregamatamil', 'Saregama Tamil', 'UCzee67JnEcuvjErRyWP3GpQ', ['tamil']),
  channel('sonysouth', 'Sony Music South', 'UCn4rEMqKtwBQ6-oEwbd4PcA', ['tamil', 'telugu', 'kannada', 'malayalam']),
  channel('zeesouth', 'Zee Music South', 'UCLsSLka8jODBozvi5VTQeaQ', ['tamil', 'telugu', 'kannada', 'malayalam']),

  channel('aditya', 'Aditya Music', 'UCNApqoVYJbYSrni4YsbXzyQ', ['telugu'], { embed: false }),
  channel('lahari', 'Lahari Music', 'UCnSqxrSfo1sK4WZ7nBpYW1Q', ['telugu', 'kannada', 'tamil']),
  channel('saregamatelugu', 'Saregama Telugu', 'UC68nKdrLbLL0Vj7ilVkLmmg', ['telugu']),
  channel('mango', 'Mango Music', 'UCWqyzn3cDkRDh3kRGWrIQwA', ['telugu']),

  channel('anand', 'Anand Audio', 'UCLtCejNl8eAg4PO_9lf2TIg', ['kannada']),
  channel('jhankar', 'Jhankar Music', 'UCqgts67ZwDd-gAasDQbZrnQ', ['kannada']),
  channel('prk', 'PRK Audio', 'UCPSb5hoJuGd_M421vocSM2A', ['kannada']),
  channel('saregamakannada', 'Saregama Kannada', 'UCKFnbjBQDzzh002TMJcyuZA', ['kannada']),

  channel('muzik247', 'Muzik247', 'UChRi1dpwnsZcIo1LSwzY0Iw', ['malayalam']),
  channel('manorama', 'Manorama Music', 'UCyx6Udkt-zEqwEaoq-uWubQ', ['malayalam']),
  channel('millennium', 'Millennium Audios', 'UCvANYBOSmq2IasMM-djF-cQ', ['malayalam']),
  channel('saregamamalayalam', 'Saregama Malayalam', 'UCoRF8GByEjmM_yHwUGIDGyQ', ['malayalam']),

  channel('speed', 'Speed Records', 'UCOsyDsO5tIt-VZ1iwjdQmew', ['punjabi'], { embed: false }),
  channel('rhythmboyz', 'Rhythm Boyz', 'UC8KlAzFi-luP2jo_gRgQk7A', ['punjabi']),
  channel('whitehill', 'White Hill Music', 'UCxQRUQmsAHA5GMAI4nddx_w', ['punjabi'], { embed: false }),
  channel('tipspunjabi', 'Tips Punjabi', 'UCF8Ar7alYrtOI5SF6b7T0xA', ['punjabi'], { embed: false }),

  channel('bhakti', 'T-Series Bhakti Sagar', 'UCaayLD9i5x4MmIoVZxXSv_g', ['hindi'], { devotional: true, embed: false }),
  channel('shemaroo', 'Shemaroo Bhakti', 'UC7ZivIYRB0fMSGh-THcTYbw', ['hindi'], { devotional: true }),
  channel('saregamabhakti', 'Saregama Bhakti', 'UC6vQRTCxutg6fJLUGkDKynQ', ['hindi'], { devotional: true }),
  channel('zeedevotional', 'Zee Music Devotional', 'UCAxc94GxnW6mi1ACG_gElIQ', ['hindi'], { devotional: true }),
  channel('rajshrisoul', 'Rajshri Soul', 'UCxoQaZS8YdKkyfBwGZay-Xg', ['hindi'], { devotional: true }),
  channel('timesspiritual', 'Times Music Spiritual', 'UCn9WB2Eb1QRSYkFxuPQHkxg', ['hindi'], { devotional: true }),
  channel('lahariDevotional', 'Lahari Music Devotional', 'UCvHtZOG5gHUnBAWjdKYCRmw', ['telugu', 'kannada', 'tamil'], { devotional: true }),
]

/**
 * Browse categories. Mood and deity categories match words in titles; they are heuristics, not editorial picks.
 * Fields: `languages` (null = every language), `only` / `exclude: 'devotional'` (restrict the feeding channels),
 * `match` (title/artist regex), `matchOrDevotional` (keep a track when it matches OR comes from a devotional label),
 * `sort` (latest | views | trending) and an optional `limit`.
 */
const ROMANTIC = /\b(romantic|love|pyaar|pyar|ishq|ishk|mohabbat|dil|tum|tera|tere|sajna|saajna|prem|premachi)\b/i
const PARTY = /\b(party|dance|dj|remix|club|nach|dhol|bhangra|disco|garba)\b/i
const BHAKTI = /\b(bhakti|bhakthi|bhajan|bhajans|aarti|arti|aarthi|chalisa|kirtan|keerthane|keerthanai|stotram|stotra|mantra|ashtakam|suprabhatam|devotional|abhang|ganpati|ganesh|hanuman|krishna|shiv|shiva|mahadev|durga|ayyappa|murugan|vitthal|balaji|venkateswara|sai baba)\b/i

export const MUSIC_CATEGORIES = [
  { id: 'latest-all', title: 'Latest Movie Songs', languages: null, exclude: 'devotional', sort: 'latest' },
  { id: 'latest-hindi', title: 'Latest Hindi Movie Songs', languages: ['hindi'], exclude: 'devotional', sort: 'latest' },
  { id: 'marathi', title: 'Latest Marathi Songs', languages: ['marathi'], exclude: 'devotional', sort: 'latest' },
  { id: 'tamil', title: 'Latest Tamil Songs', languages: ['tamil'], exclude: 'devotional', sort: 'latest' },
  { id: 'telugu', title: 'Latest Telugu Songs', languages: ['telugu'], exclude: 'devotional', sort: 'latest' },
  { id: 'kannada', title: 'Latest Kannada Songs', languages: ['kannada'], exclude: 'devotional', sort: 'latest' },
  { id: 'malayalam', title: 'Latest Malayalam Songs', languages: ['malayalam'], exclude: 'devotional', sort: 'latest' },
  { id: 'punjabi', title: 'Latest Punjabi Songs', languages: ['punjabi'], exclude: 'devotional', sort: 'latest' },
  { id: 'trending', title: 'Trending Music Videos', languages: null, exclude: 'devotional', sort: 'trending' },
  { id: 'bollywood-hits', title: 'Bollywood Hits', languages: ['hindi'], exclude: 'devotional', sort: 'views' },
  { id: 'romantic', title: 'Romantic Songs', languages: null, exclude: 'devotional', sort: 'views', match: ROMANTIC },
  { id: 'party', title: 'Party Songs', languages: null, exclude: 'devotional', sort: 'views', match: PARTY },
  { id: 'devotional', title: 'Bhakti & Devotional', languages: null, matchOrDevotional: true, match: BHAKTI, sort: 'latest' },
]

/** Shelves for a single language, newest film songs first. */
export const languageCategories = (language, label) => [
  { id: `latest-${language}`, title: `Latest ${label} Movie Songs`, languages: [language], exclude: 'devotional', sort: 'latest', limit: 30 },
  { id: `trending-${language}`, title: `Trending ${label} Songs`, languages: [language], exclude: 'devotional', sort: 'trending' },
  { id: `hits-${language}`, title: `Most Viewed ${label} Songs`, languages: [language], exclude: 'devotional', sort: 'views' },
  { id: `romantic-${language}`, title: `${label} Romantic Songs`, languages: [language], exclude: 'devotional', sort: 'views', match: ROMANTIC },
  { id: `party-${language}`, title: `${label} Party Songs`, languages: [language], exclude: 'devotional', sort: 'views', match: PARTY },
  { id: `bhakti-${language}`, title: `${label} Bhakti`, languages: [language], matchOrDevotional: true, match: BHAKTI, sort: 'latest' },
]

/** The Bhakti view: devotional labels only, split by the kind of song or the deity. */
export const BHAKTI_VIEW = { id: 'bhakti', label: 'Bhakti' }

const devotional = (id, title, match, sort = 'latest') => ({ id: `bhakti-${id}`, title, languages: null, only: 'devotional', sort, match })

export const BHAKTI_CATEGORIES = [
  { id: 'bhakti-latest', title: 'Latest Bhakti Songs', languages: null, only: 'devotional', sort: 'latest', limit: 30 },
  { id: 'bhakti-popular', title: 'Most Viewed Bhakti Songs', languages: null, only: 'devotional', sort: 'views' },
  devotional('aarti', 'Aarti & Chalisa', /\b(aarti|arti|aarthi|chalisa|aarti sangrah)\b/i),
  devotional('bhajan', 'Bhajans & Kirtan', /\b(bhajan|bhajans|kirtan|keerthane|keerthanai|abhang|bhakti geet|stuti)\b/i),
  devotional('hanuman-ram', 'Hanuman & Ram', /\b(hanuman|bajrang|bajrangbali|ram|ramayan|sita|siya|jai shri ram)\b/i),
  devotional('krishna', 'Krishna & Radha', /\b(krishna|krishn|radha|govind|gopal|kanha|kanhaiya|hare krishna|vitthal|vithoba)\b/i),
  devotional('shiv', 'Shiv & Mahadev', /\b(shiv|shiva|shankar|mahadev|bholenath|bhole|om namah shivaya|shivaya)\b/i),
  devotional('ganesh', 'Ganesh & Ganpati', /\b(ganesh|ganesha|ganpati|ganapati|vinayaka|bappa)\b/i),
  devotional('devi', 'Devi & Mata', /\b(durga|devi|mata|maa|amba|ambe|lakshmi|laxmi|navratri|sherawali|vaishno|amman)\b/i),
  devotional('south', 'Balaji, Ayyappa & Murugan', /\b(balaji|venkateswara|venkatesh|ayyappa|ayyappan|murugan|sai baba|saibaba|sai)\b/i),
  devotional('mantra', 'Mantra & Stotram', /\b(mantra|mantras|stotram|stotra|ashtakam|suprabhatam|gayatri|mahamrityunjaya|shloka|slokas?)\b/i),
]

/** Channels that feed a category. */
export const channelsFor = (category, language) =>
  MUSIC_CHANNELS.filter((c) => {
    if (category.only === 'devotional' && !c.devotional) return false
    if (category.exclude === 'devotional' && c.devotional) return false
    const wanted = language ? [language] : category.languages
    return !wanted || c.languages.some((l) => wanted.includes(l))
  })
