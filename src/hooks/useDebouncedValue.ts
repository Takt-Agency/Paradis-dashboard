import { useEffect, useState } from 'react'

/** Valeur recopiée après `delay` ms sans changement (recherche dans les listes : 300 ms) */
export function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    if (Object.is(debounced, value)) return
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay, debounced])
  return debounced
}
