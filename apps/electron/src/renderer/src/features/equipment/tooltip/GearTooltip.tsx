import { useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

import { effectText, signed, tooltipModel, type GearSet } from '../../../../../shared/gear-tooltip'

import { grades, useUiIcons } from './uiIcons'
type Model = ReturnType<typeof tooltipModel>
const colors = ['white', '#ffd342', '#cb93ff', '#8ded74', '#ff7070']
const panel =
  'rounded-app border bg-[#303641]/95 px-3 py-2 text-[12px] leading-[17px] text-white shadow-xl'
const divider = 'my-1.5 h-0 border-0 border-t border-solid border-white/20'

export function GearTooltip({ model: m, candidates = 1 }: { model: Model; candidates?: number }) {
  const icons = useUiIcons()
  const grade = grades[m.potentials[0].grade ?? '']
  return (
    <div className={panel + ' w-[300px]'} style={{ borderColor: grade?.[1] ?? '#677482' }}>
      <div className="text-center">
        {Array.from({ length: Math.ceil(Math.max(m.maxStar, m.stars) / 15) }, (_, row) => (
          <div key={row} className="leading-3">
            {Array.from(
              { length: Math.min(15, Math.max(m.maxStar, m.stars) - row * 15) },
              (_, i) => (
                <span
                  key={i}
                  className={i && i % 5 === 0 ? 'ml-2' : ''}
                  style={{ color: row * 15 + i < m.stars ? '#ffd342' : '#626e80' }}
                >
                  {icons[row * 15 + i < m.stars ? 'starForce_star' : 'starForce_empty'] ? (
                    <img
                      className="inline-block"
                      alt="★"
                      src={icons[row * 15 + i < m.stars ? 'starForce_star' : 'starForce_empty']}
                    />
                  ) : (
                    '★'
                  )}
                </span>
              )
            )}
          </div>
        ))}
        <h3 className="mt-1 text-[15px] font-bold">{m.name}</h3>
        {candidates > 1 && <div className="text-slate-300">후보 {candidates}개</div>}
        <div className="text-orange-300">
          {m.trade}
          {m.cuts > 0 && <div>가위 사용 잔여 횟수 {m.cuts}회</div>}
        </div>
      </div>
      <hr className={divider} />
      <div className="flex items-center gap-3">
        {m.icon && (
          <div className="grid size-[72px] shrink-0 place-items-center rounded-app bg-slate-400/70">
            <img
              alt=""
              src={m.icon}
              referrerPolicy="no-referrer"
              // 2배로 그리되 칸(72px, 여백 4px)을 넘는 큰 아이콘은 칸에 맞춰 줄인다
              onLoad={(e) => {
                const img = e.currentTarget
                const size = Math.max(img.naturalWidth, img.naturalHeight)
                img.style.zoom = String(Math.min(2, 64 / size))
              }}
              className="max-w-none [image-rendering:pixelated]"
            />
          </div>
        )}
        <div className="flex-1 text-right">
          <div className="text-slate-300">전투력 증가량</div>
          <strong className="text-xl">0</strong>
          <div>
            <span className="rounded-app bg-slate-600 px-2">{m.slot}</span>
          </div>
        </div>
      </div>
      {m.jobs.length > 0 && (
        <div className="mt-1 flex justify-between">
          착용 직업{' '}
          {m.jobs.map((j) => (
            <span key={j.name} className={j.enabled ? 'text-white' : 'text-slate-500'}>
              {j.name}
            </span>
          ))}
        </div>
      )}
      <div>
        요구 레벨 Lv. {m.level}
        {m.decrease > 0 && (
          <>
            {' '}
            ({m.level + m.decrease}
            <span className="text-green-400"> - {m.decrease}</span>)
          </>
        )}
      </div>
      <hr className={divider} />
      {m.skills.map((skill) => (
        <div key={skill} className="text-green-300">
          {skill} 사용 가능
        </div>
      ))}
      {m.speed > 0 && <div>공격속도 {m.speed}단계</div>}
      {m.lines.map((line) => (
        <div key={line.label}>
          {line.label}{' '}
          <span className={line.parts.length ? 'text-cyan-300' : ''}>
            {signed(line.total)}
            {line.unit}
          </span>
          {line.parts.length > 0 && (
            <>
              {' '}
              (
              {line.parts.map((value, i) =>
                i && !value ? null : (
                  <span key={i} style={{ color: colors[i] }}>
                    {i ? ' ' + signed(value) : value}
                  </span>
                )
              )}
              )
            </>
          )}
        </div>
      ))}
      <div className="text-slate-300">{m.scroll}</div>
      <div className="text-orange-300">{m.exceptional}</div>
      {m.description && (
        <div className="mt-1 whitespace-pre-line">{m.description.replaceAll('\\n', '\n')}</div>
      )}
      {m.potential === 'none' && <div>잠재능력 설정 불가</div>}
      {m.potential === 'fixed' && <div>고정 잠재능력</div>}
      {m.potentials.map((p) => {
        const meta = grades[p.grade ?? '']
        // 위컴알처럼 잠재 · 에디셔널 모두 등급 아이콘(레어 · 에픽 · 유니크 · 레전드리)을 쓴다
        const title = icons['potential_title_' + (meta?.[2] ?? 'normal')]
        const detail = meta && icons['potential_detail_' + meta[2]]
        return p.grade || p.lines.length ? (
          <div key={p.title}>
            <hr className={divider} />
            <strong style={{ color: meta?.[1] }}>
              {title ? (
                <img alt="" className="mr-1 inline-block" src={title} />
              ) : (
                meta && '[' + meta[0] + '] '
              )}
              {p.title} {p.grade}
            </strong>
            {p.lines.map(
              (line, i) =>
                line && (
                  <div key={i}>
                    {detail && <img alt="" className="mr-1 inline-block" src={detail} />}
                    {line}
                  </div>
                )
            )}
          </div>
        ) : null
      })}
      {m.soul.length > 0 && (
        <div className="text-yellow-300">
          <hr className={divider} />
          {m.soul.join(' · ')}
        </div>
      )}
      <div className="text-orange-300">{m.notes.join(' · ')}</div>
    </div>
  )
}

export function SetItemTooltip({
  set,
  count,
  ids
}: {
  set: GearSet
  count: number
  ids: number[]
}) {
  return (
    <div className={panel + ' w-[265px] border-slate-500'}>
      <h3 className="text-center font-bold text-green-300">
        {set.name} ({count}/{set.completeCount})
      </h3>
      <hr className={divider} />
      {Object.entries(set.itemIds).map(([key, part]) => (
        <div
          key={key}
          className={
            'flex justify-between gap-1 ' +
            (part.ids.some((id) => ids.includes(id)) ? 'text-white' : 'text-slate-400')
          }
        >
          <span>{part.name ?? part.ids[0]}</span>
          <span className="shrink-0">{part.typeName}</span>
        </div>
      ))}
      <hr className={divider} />
      {Object.entries(set.effects).map(([n, effects]) => (
        <div
          key={n}
          className={'mt-1 flex gap-2 ' + (Number(n) <= count ? 'text-white' : 'text-slate-400')}
        >
          <strong className={'shrink-0 ' + (Number(n) <= count ? 'text-green-300' : '')}>
            {n}세트 효과
          </strong>
          <div>
            {Object.entries(effects).map(([key, value]) => (
              <div key={key} className="whitespace-pre-line">
                {effectText(key, value)}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

export function HoverTooltip({
  model,
  candidates,
  ids,
  x,
  y
}: {
  model: Model
  candidates?: number
  ids: number[]
  x: number
  y: number
}) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = ref.current!
    function place() {
      const scale = Math.min(
        1,
        (innerWidth - 8) / node.offsetWidth,
        (innerHeight - 8) / node.offsetHeight
      )
      const width = node.offsetWidth * scale
      node.style.transform = 'scale(' + scale + ')'
      node.style.left =
        (x + 14 + width <= innerWidth - 4 ? x + 14 : Math.max(4, x - width - 14)) + 'px'
      node.style.top =
        Math.max(4, Math.min(y + 14, innerHeight - node.offsetHeight * scale - 4)) + 'px'
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  })
  return createPortal(
    <div
      ref={ref}
      role="tooltip"
      className="pointer-events-none fixed z-50 flex w-max origin-top-left items-start gap-1"
    >
      <GearTooltip model={model} candidates={candidates} />
      {model.set && <SetItemTooltip set={model.set} count={model.equippedSetCount} ids={ids} />}
    </div>,
    document.body
  )
}
