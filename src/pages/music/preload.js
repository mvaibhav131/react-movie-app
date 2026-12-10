import { warmMusic } from '../../services/music/musicService'

/** Fetches the Music page code and its first shelves ahead of the tap, so the page opens already filled. */
export const preloadMusic = () => {
  import('./Music')
  warmMusic()
}
