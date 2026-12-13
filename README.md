# VM Flix

Mobile-first movie, TV, web-series, live-cricket and music-video app built with React 18, Vite, Redux Toolkit, React Router and Sass. Titles, posters and metadata come from [TMDB](https://www.themoviedb.org).

## Run it

```bash
npm install
cp .env.example .env.local   # add your TMDB token
npm run dev                  # http://localhost:5173
```

| Script | Purpose |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` / `npm run preview` | Production build / serve it locally |
| `npm run lint` | ESLint (zero warnings allowed) |
| `npm test` | Vitest unit tests |

## Configuration

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_TMDB_TOKEN` | yes | TMDB "API Read Access Token" (free: themoviedb.org/settings/api) |
| `VITE_YOUTUBE_API_KEY` | no | Full Music catalogue and search (YouTube Data API v3). Without it Music lists official label channels |
| `VITE_CRICAPI_KEY` | no | Live scores from CricAPI. Without it fixtures come from TheSportsDB (limited coverage) |
| `VITE_SPORTSDB_KEY` | no | TheSportsDB key (public test key by default) |
| `VITE_CATALOG_URL` | no | Location of the licensed catalogue (default `/catalog.json`) |
| `VITE_WATCH_URL` | no | Site that "Watch Now" opens for titles that don't play in this app (default `https://vmflix.netlify.app`) |

`VITE_*` values are bundled into the client, so use keys that are safe to expose and restrict them by referrer. On Netlify set them under Site settings > Environment variables.

## What plays on VM Flix

Playback goes through one service (`src/services/playback`) that only accepts sources VM Flix may stream:

- **`public/catalog.json`**: titles you own, are licensed for, or that carry an open licence. Add an entry per TMDB id with direct `hls` / `mp4` / `webm` URLs (CORS-enabled) and the licence details; the title then shows **Watch Now** and plays instantly. See the schema in `src/services/catalog.js`.
- **Internet Archive**: only `feature_films` items marked public-domain or Creative Commons, with an exact title and year match.
- **Official YouTube channels** (`public/free-movies.json`): complete films that studios and distributors such as Rajshri, Shemaroo, Pen Movies, Eagle and Goldmines publish for free. They play in YouTube's own embedded player and are marked **YouTube**; browse them under YouTube Movies. The index is generated, not hand-written:

  ```bash
  npm run build:free-movies                      # all channels in src/config/freeMovieChannels.js
  npm run build:free-movies -- --only=rajshri    # a single channel
  ```

  It needs `VITE_YOUTUBE_API_KEY` and `VITE_TMDB_TOKEN` in `.env.local`, takes a few minutes, and keeps only public, embeddable uploads of feature length that match a TMDB film by name, year and runtime. An upload whose title credits cast that is not in the matched film is refused, so a borrowed name cannot index a different film. YouTube's API terms require stored API data to be refreshed within 30 days, so run it at least monthly. A few uploads still refuse to play in an embed; the watch page then moves to the next source or offers "Open on YouTube".

  Uploads also drift after they are indexed: videos get taken down, renamed, or turn out to play a different film. Audit the index and drop whatever no longer deserves its place:

  ```bash
  npm run audit:free-movies          # report taken-down, renamed and wrong-film uploads
  npm run audit:free-movies -- --fix # drop them from public/free-movies.json
  ```

  The cast check needs `VITE_TMDB_TOKEN`; the rest runs without it. Viewers can report a wrong upload themselves with the **Wrong video? Skip it** button under the YouTube player; the upload is then skipped on that device for good.

Everything else shows its trailer, and **Watch Now** opens the title on the player at `VITE_WATCH_URL` (`<VITE_WATCH_URL>/watch/movie/<tmdb id>` or `/watch/tv/<tmdb id>`). Titles that haven't been released yet show their release date instead. This app embeds no third-party streaming sites.

**Languages.** `/south-indian` has a chip per language (Tamil by default, Telugu, Kannada, Malayalam) and `/hollywood` lists English-language films; both are in the top navigation. Films are always sorted by the original language TMDB gives them, so a dubbed film stays in its own section (Kantara is under Kannada, not Hindi). Hollywood has a **Free on YouTube** tab with full films from official channels that play in the app. Each South Indian language and Hollywood also have a **Has Hindi dub** tab: TMDB has no "dubbed" flag, so it holds the films with a Hindi dub from an official YouTube upload (they play in the app in Hindi) plus the films where TMDB lists a Hindi-language release or a Hindi translation (`src/services/hindiDubs/evidence.js`). For South Indian films the translation needs a 2005+ release and 100+ votes. For Hollywood a Hindi title is nearly universal (usually only a transliteration), so it also needs a release in India and 1,000+ votes (100+ for films from the last two years). That group favours precision over recall and isn't confirmed per film. Run `npm run build:free-movies` to pick up new YouTube films and `npm run build:hindi-dubs` to refresh `public/hindi-dubbed.json`.

**Audio language.** TMDB keeps one id per film, so a Hindi dub has no id of its own. The film page shows an **Audio** picker (original language first, then each dub that is known) and carries the choice as `?audio=hi`: in the app's own links (`/movie/<id>?audio=hi`, `/watch/movie/<id>?audio=hi`) and in the **Watch Now** link to `VITE_WATCH_URL` (`<VITE_WATCH_URL>/watch/movie/<id>?audio=hi`). In the app, the player prefers the upload in that audio and otherwise the original-language upload over a dub, with a notice when it has to fall back. The other site has to read `?audio` itself.

## Search

The search overlay forgives spelling: `bahibali` finds Bahubali and `kgff` finds K.G.F. TMDB itself only matches exact words, so when a query has few close matches, likely misspellings of it are searched too and everything is ranked by closeness (`src/services/searchQuery.js`). A year at the end limits results to that year (`ghatak 2025`, `war (2019)`), using TMDB's release-year filter for films and first-air year for shows; a year with no match gives no results rather than other years. The mic button in the search box searches by voice through the browser's speech recognition (Chrome, Edge and Safari; it is hidden where the browser has none) and needs microphone permission. Every search box has it: the main search overlay, YouTube Movies, each language page (Marathi, South Indian, Hollywood) and Music. They share `src/components/searchField`.

## Slow and offline connections

The app is built to open on a weak connection instead of waiting on it:

- **First paint** doesn't wait for anything: the page shows a splash from the HTML itself, and the Poppins font loads without blocking, so a slow or blocked font server can't leave a blank screen.
- **Timeouts.** A TMDB request that hasn't answered in 10 s is retried once and then fails with a clear message and a Retry button, instead of a spinner that never ends. The YouTube movie, Hindi dub and catalogue lists, Music and cricket videos have the same limit (`src/utils/http.js`). A dropped connection says "You're offline" at once.
- **Service worker** (`public/sw.js`, production builds only). It saves the app files, TMDB data and images, so a second visit opens almost instantly and pages you've already opened keep working offline. Recent data (10 minutes for TMDB, 30 for the list files) is shown at once and refreshed in the background; older data is shown if the network hasn't answered within 3.5 s. Pages you've never opened can't load offline. Change `VERSION` in `sw.js` if you change what it saves. YouTube, video and live data are never touched.
- **Lighter images.** When the browser reports data saver or a 2G/3G connection (Chrome, Edge, Android browsers), the largest image sizes are skipped and the home banner stops preloading and rotating (`src/utils/network.js`).
- **Chunk retry.** A page's code that fails to download is retried before an error is shown (`src/utils/lazyRetry.js`).
- `public/_headers` marks the hashed files in `/assets` as cacheable for a year on Netlify, so they aren't re-checked on every visit.

## Cricket

The Live page lists scores and fixtures (TheSportsDB, or CricAPI with a key) and, with a YouTube key, plays the free live streams, replays and highlights that official channels publish (ICC, cricket.com.au, Sri Lanka Cricket, Cricket South Africa, Bangladesh Cricket, Mumbai Indians). Matches whose rights belong to a broadcaster, such as the IPL, link to that broadcaster; they are not streamed here.

## Music

With `VITE_YOUTUBE_API_KEY` set, the Music page opens with the latest movie songs and then shows trending, most viewed, romantic, party and Bhakti shelves for the chosen language (Hindi, Marathi, Tamil, Telugu, Kannada, Malayalam, Punjabi) or for all of them. The **Bhakti** chip groups devotional songs by aarti, bhajan, deity and mantra. Everything comes from official label channels listed in `src/config/music.js`.

- Labels that publish in several languages (Sony Music South, Zee Music South, Lahari) are split per song using the video's declared language, then the language name or script in its title, tags and description. A song whose language can't be told appears only under **All**.
- Label data is cached in the browser for 6 hours and older copies are shown instantly while they refresh, so repeat visits open without waiting.
- While a song plays, the title, artist and play / pause / next / previous controls are published to the lock screen through the Media Session API, and the player asks to resume if the browser pauses it as the screen turns off. Songs play in YouTube's own embed, so whether sound continues with the screen off is decided by the phone's browser and YouTube.

## Layout

```
src/config      routes, navigation, languages, env
src/services    TMDB client, discover, playback providers, downloads, cricket, music
src/store       Redux: favourites, watch history, progress, downloads, playlists, prefs (per user, localStorage)
src/hooks       data and UI hooks
src/components  shared UI (video player, carousel, modal, header...)
src/pages       route screens, lazy-loaded
```

## Notes

- Accounts are local to the browser (no backend); passwords are PBKDF2-hashed before being stored.
- Downloads use Cache Storage and are offered only for sources flagged `downloadable: true`.
