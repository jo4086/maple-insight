import { useEffect, useRef, useState } from 'react'
export function useIcons(ids: string) {
  const cache = useRef(new Map<number, string | null>())
  const [icons, setIcons] = useState<Record<number, string | null>>({})
  useEffect(() => {
    if (!ids) return
    let active = true
    const visible = ids.split(',').map(Number)
    const missing = visible.filter((id) => !cache.current.has(id))
    async function load() {
      for (let i = 0; i < missing.length && active; i += 200) {
        const result = await window.api.equipmentIcons(missing.slice(i, i + 200))
        for (const [id, url] of Object.entries(result)) cache.current.set(Number(id), url)
      }
      if (active)
        setIcons(Object.fromEntries(visible.map((id) => [id, cache.current.get(id) ?? null])))
    }
    void load().catch(() => {
      if (active) setIcons({})
    })
    return () => {
      active = false
    }
  }, [ids])
  return icons
}
