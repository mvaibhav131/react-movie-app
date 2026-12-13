const connection = () => (typeof navigator === 'undefined' ? undefined : navigator.connection || navigator.mozConnection || navigator.webkitConnection)

/**
 * True when the browser reports data-saver or a 2G/3G-class connection (Chrome, Edge and Android browsers; others
 * do not expose it, so they are treated as fast). Used to skip heavy images and background loading.
 */
export const isSlowConnection = () => {
  const info = connection()
  if (!info) return false
  return !!info.saveData || ['slow-2g', '2g', '3g'].includes(info.effectiveType)
}
