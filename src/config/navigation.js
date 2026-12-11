import {
  IoHomeOutline,
  IoHome,
  IoFilmOutline,
  IoFilm,
  IoTvOutline,
  IoTv,
  IoAlbumsOutline,
  IoAlbums,
  IoRadioOutline,
  IoRadio,
  IoMusicalNotesOutline,
  IoMusicalNotes,
  IoLanguageOutline,
  IoLanguage,
  IoCompassOutline,
  IoCompass,
  IoHeartOutline,
  IoHeart,
  IoTimeOutline,
  IoTime,
  IoStarOutline,
  IoStar,
  IoLogoYoutube,
} from 'react-icons/io5'

/**
 * Primary navigation. `bottom` items appear in the mobile bottom bar; everything is reachable from the drawer.
 */
export const NAV_ITEMS = [
  { id: 'home', label: 'Home', to: '/', end: true, bottom: true, icon: IoHomeOutline, iconActive: IoHome },
  { id: 'movies', label: 'Movies', to: '/movies', bottom: true, icon: IoFilmOutline, iconActive: IoFilm },
  { id: 'free', label: 'YouTube Movies', to: '/free', icon: IoLogoYoutube, iconActive: IoLogoYoutube },
  { id: 'tv', label: 'TV Shows', to: '/tv-shows', icon: IoTvOutline, iconActive: IoTv },
  { id: 'web', label: 'Web Series', to: '/web-series', icon: IoAlbumsOutline, iconActive: IoAlbums },
  { id: 'live', label: 'Live Cricket', short: 'Live', to: '/live', bottom: true, icon: IoRadioOutline, iconActive: IoRadio },
  { id: 'music', label: 'Music', to: '/music', bottom: true, icon: IoMusicalNotesOutline, iconActive: IoMusicalNotes, preload: () => import('../pages/music/preload').then((m) => m.preloadMusic()) },
  { id: 'marathi', label: 'Marathi', to: '/marathi', icon: IoLanguageOutline, iconActive: IoLanguage },
  { id: 'south', label: 'South Indian', to: '/south-indian', icon: IoCompassOutline, iconActive: IoCompass },
  { id: 'hollywood', label: 'Hollywood', to: '/hollywood', icon: IoStarOutline, iconActive: IoStar },
  { id: 'favourites', label: 'Favourites', to: '/favourites', bottom: true, icon: IoHeartOutline, iconActive: IoHeart },
  { id: 'history', label: 'Watch history', to: '/history', icon: IoTimeOutline, iconActive: IoTime },
]

/** Favourites has its own header button and History lives in the account menu, so neither is repeated in the desktop link row. */
export const DESKTOP_NAV = NAV_ITEMS.filter((item) => item.id !== 'favourites' && item.id !== 'history')
export const BOTTOM_NAV = NAV_ITEMS.filter((item) => item.bottom)
