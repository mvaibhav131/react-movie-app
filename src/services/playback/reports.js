import { local } from '../../utils/storage'

const KEY = 'vmflix:reported-videos'
const MAX_REPORTED = 200

const read = () => {
  const list = local.read(KEY, [])
  return Array.isArray(list) ? list.filter((id) => typeof id === 'string') : []
}

/** Remembers an upload the viewer reported as the wrong film, so it is not offered again on this device. */
export const reportVideo = (videoId) => {
  if (typeof videoId !== 'string' || !videoId) return
  local.write(KEY, [videoId, ...read().filter((id) => id !== videoId)].slice(0, MAX_REPORTED))
}

export const isReported = (videoId) => typeof videoId === 'string' && read().includes(videoId)

export const clearReports = () => local.remove(KEY)
