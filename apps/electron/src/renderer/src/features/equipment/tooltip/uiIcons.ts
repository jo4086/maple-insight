import { useEffect, useState } from 'react'
type Icons = Record<string, string>
let request: Promise<Icons> | undefined
let cached: Icons = {}
export function useUiIcons() {
  const [icons, setIcons] = useState(cached)
  useEffect(() => {
    if (!window.api?.equipmentUiIcons) return
    request ??= window.api.equipmentUiIcons().catch(() => ({}))
    void request.then((result) => {
      cached = result
      setIcons(result)
    })
  }, [])
  return icons
}
export const grades: Record<string, [string, string, string]> = {
  레전드리: ['L', '#cdff14', 'legendary'],
  유니크: ['U', '#ffc901', 'unique'],
  에픽: ['E', '#b472f1', 'epic'],
  레어: ['R', '#66ffff', 'rare'],
  노멀: ['N', '#66ffff', 'normal']
}
