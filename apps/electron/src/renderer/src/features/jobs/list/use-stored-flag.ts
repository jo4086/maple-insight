import { useState } from 'react'

/** A boolean UI preference that survives page changes and app restarts (per machine). */
export function useStoredFlag(key: string, initial: boolean): [boolean, (value: boolean) => void] {
  const [value, setValue] = useState(() => {
    const stored = localStorage.getItem(key)
    return stored === null ? initial : stored === 'true'
  })
  const update = (next: boolean) => {
    localStorage.setItem(key, String(next))
    setValue(next)
  }
  return [value, update]
}
