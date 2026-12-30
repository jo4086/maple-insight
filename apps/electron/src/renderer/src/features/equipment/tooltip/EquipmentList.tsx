import { useEffect, useState } from 'react'

import { tooltipModel, type ApiItem, type EquipmentMatch } from '../../../../../shared/gear-tooltip'
import { useWorkspace } from '../../../app/WorkspaceContext'

import { HoverTooltip } from './GearTooltip'
import { grades, useUiIcons } from './uiIcons'

export function EquipmentList({ items }: { items: ApiItem[] }) {
  const {
    version: { currentVersion }
  } = useWorkspace()
  return <Rows key={currentVersion} version={currentVersion} items={items} />
}
function Rows({ version, items }: { version: string; items: ApiItem[] }) {
  const icons = useUiIcons()
  const [matches, setMatches] = useState<EquipmentMatch[] | null>()
  const [hover, setHover] = useState<{ index: number; x: number; y: number } | null>(null)
  useEffect(() => {
    let live = true
    if (version)
      void window.api
        .matchEquipment({ version, items })
        .then((result) => {
          if (live) setMatches(result)
        })
        .catch(() => {
          if (live) setMatches(null)
        })
    return () => {
      live = false
    }
  }, [items, version])
  const match = hover ? matches?.[hover.index] : null
  const ids = match?.set
    ? (matches?.flatMap((m) =>
        m.gear && m.set?.setItemId === match.set?.setItemId ? [m.gear.id] : []
      ) ?? [])
    : []
  return (
    <div className="min-h-0 flex-1 overflow-auto text-small" onScroll={() => setHover(null)}>
      {(!version || matches === null) && (
        <p className="p-3 text-app-warning">장비 데이터 없음({version || '버전 미선택'})</p>
      )}
      {items.length === 0 && <p className="p-3">착용 장비 없음</p>}
      {items.map((item, index) => (
        <div
          key={item.item_equipment_slot}
          className="grid grid-cols-[100px_32px_1fr_60px_80px] items-center gap-2 border-b border-app-border px-3 py-1 hover:bg-app-input"
          onMouseEnter={(e) => setHover({ index, x: e.clientX, y: e.clientY })}
          onMouseMove={(e) => setHover({ index, x: e.clientX, y: e.clientY })}
          onMouseLeave={() => setHover(null)}
        >
          <span>{item.item_equipment_slot}</span>
          <span>
            {item.item_icon && (
              <img
                alt=""
                src={item.item_icon}
                referrerPolicy="no-referrer"
                className="size-8 object-contain [image-rendering:pixelated]"
              />
            )}
          </span>
          <span>{item.item_name}</span>
          <span className="text-app-warning">★ {item.starforce ?? 0}</span>
          <span>
            {icons['potential_title_' + grades[item.potential_option_grade ?? '']?.[2]] && (
              <img
                className="mr-1 inline-block"
                alt=""
                src={icons['potential_title_' + grades[item.potential_option_grade ?? '']?.[2]]}
              />
            )}
            {item.potential_option_grade ?? '–'}
          </span>
        </div>
      ))}
      {hover && (
        <HoverTooltip
          {...hover}
          model={tooltipModel(
            match?.gear ?? null,
            items[hover.index],
            match?.set ?? null,
            ids.length
          )}
          candidates={match?.candidates}
          ids={ids}
        />
      )}
    </div>
  )
}
