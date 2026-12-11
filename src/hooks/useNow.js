import { useEffect, useState } from 'react'

/** Current time in ms, refreshed every `intervalMs`, so relative labels such as "2 min ago" stay correct. */
export default function useNow(intervalMs = 30000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(timer)
  }, [intervalMs])
  return now
}
