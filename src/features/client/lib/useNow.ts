import { useEffect, useState } from 'react'

/** Heure courante rafraîchie à intervalle régulier (comptes à rebours, délais 72 h / 48 h) */
export function useNow(intervalMs = 60_000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}
