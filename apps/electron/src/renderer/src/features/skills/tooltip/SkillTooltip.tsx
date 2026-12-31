import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import type { SkillDetail } from '../../../../../shared/skill-groups'
import { loadSkillDetail } from '../skill-detail-cache'

import type { TooltipLine, TooltipPiece } from './skill-tooltip-model'
import { clampLevel, skillTooltipModel } from './skill-tooltip-model'

type SkillTooltipProps = {
  version: string
  skillId: string
  /** 처음 보일 레벨. 없으면 마스터 레벨 */
  level?: number
  /** 툴팁 머리의 아이콘(없으면 빈 칸) */
  icon?: string | null
  children: React.ReactNode
}

type Hover = { x: number; y: number }

const OFFSET = 16

/**
 * 인게임 스킬 툴팁(사용자 요청 2026-12-29).
 * - 마우스를 올리면 커서 옆에 뜬다.
 * - 휠 버튼(가운데 버튼)을 누르면 레벨 비교(`[현재레벨 a > b]`)를 켜고 끈다.
 * - 비교 중에는 휠 위/아래(또는 ↑/↓)로 비교 레벨을 1씩 바꾼다.
 * - 마우스가 벗어나면 사라지고 비교도 처음으로 돌아간다.
 * 레벨 조절은 보기 전용이다.
 */
export function SkillTooltip({
  version,
  skillId,
  level,
  icon,
  children
}: SkillTooltipProps): React.JSX.Element {
  const anchor = useRef<HTMLSpanElement>(null)
  const [hover, setHover] = useState<Hover | null>(null)
  const [detail, setDetail] = useState<SkillDetail | null>(null)
  const [failed, setFailed] = useState(false)
  const [compare, setCompare] = useState<number | null>(null)

  const maxLevel = detail ? detail.maxLevel || Number(detail.skill.maxLevel) || 1 : 1
  const base = clampLevel(level ?? maxLevel, maxLevel)

  useEffect(() => {
    if (!hover || detail || failed) return
    let active = true
    loadSkillDetail(version, skillId).then(
      (d) => active && setDetail(d),
      () => active && setFailed(true)
    )
    return () => {
      active = false
    }
  }, [hover, detail, failed, version, skillId])

  // 비교 중 휠은 페이지를 스크롤하지 않는다. React의 onWheel은 passive라 직접 붙인다.
  useEffect(() => {
    const element = anchor.current
    if (!element) return
    const onWheel = (event: WheelEvent): void => {
      if (compare === null) return
      event.preventDefault()
      const step = event.deltaY < 0 ? 1 : -1
      setCompare((current) => (current === null ? current : clampLevel(current + step, maxLevel)))
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [compare, maxLevel])

  useEffect(() => {
    if (!hover || compare === null) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
      event.preventDefault()
      const step = event.key === 'ArrowUp' ? 1 : -1
      setCompare((current) => (current === null ? current : clampLevel(current + step, maxLevel)))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [hover, compare, maxLevel])

  const leave = (): void => {
    setHover(null)
    setCompare(null)
  }

  return (
    <span
      className="inline-block align-middle"
      data-skill-tooltip={skillId}
      onAuxClick={(event) => event.button === 1 && event.preventDefault()}
      onMouseDown={(event) => {
        if (event.button !== 1) return
        // 가운데 버튼의 자동 스크롤을 막고 비교를 켜고 끈다.
        event.preventDefault()
        setCompare((current) =>
          current === null ? clampLevel(base + 1 > maxLevel ? base - 1 : base + 1, maxLevel) : null
        )
      }}
      onMouseEnter={(event) => setHover({ x: event.clientX, y: event.clientY })}
      onMouseLeave={leave}
      onMouseMove={(event) => setHover({ x: event.clientX, y: event.clientY })}
      ref={anchor}
    >
      {children}
      {hover &&
        createPortal(
          <TooltipPanel
            at={hover}
            base={base}
            compare={compare}
            detail={detail}
            failed={failed}
            icon={icon}
            version={version}
          />,
          document.body
        )}
    </span>
  )
}

function TooltipPanel({
  at,
  base,
  compare,
  detail,
  failed,
  icon,
  version
}: {
  at: Hover
  base: number
  compare: number | null
  detail: SkillDetail | null
  failed: boolean
  icon?: string | null
  version: string
}): React.JSX.Element {
  const panel = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState({ left: at.x + OFFSET, top: at.y + OFFSET })

  // 화면 밖으로 나가지 않게 커서 반대편으로 옮긴다.
  useLayoutEffect(() => {
    const box = panel.current?.getBoundingClientRect()
    const width = box?.width ?? 0
    const height = box?.height ?? 0
    let left = at.x + OFFSET
    let top = at.y + OFFSET
    if (left + width > window.innerWidth - 4) left = Math.max(4, at.x - OFFSET - width)
    if (top + height > window.innerHeight - 4) top = Math.max(4, window.innerHeight - 4 - height)
    setPosition((current) =>
      current.left === left && current.top === top ? current : { left, top }
    )
  }, [at.x, at.y, detail, compare])

  const model = detail ? skillTooltipModel(detail, base, compare) : null
  return (
    <div
      aria-label="스킬 툴팁"
      className="pointer-events-none fixed z-50 w-[420px] rounded-app border border-[#5a6270] bg-[#0d1117]/95 p-3 text-xs leading-5 text-[#e6e6e6] shadow-xl select-none"
      ref={panel}
      role="tooltip"
      style={position}
    >
      {!model ? (
        <p className="text-[#9aa4b2]">{failed ? '스킬 정보를 읽지 못했습니다' : '불러오는 중…'}</p>
      ) : (
        <>
          <p className="mb-2 text-center text-sm font-bold text-white">{model.name}</p>
          <div className="flex gap-3">
            {/* 아이콘(32px)을 정수 배율 2배로 키우고 픽셀을 보간하지 않는다(인게임 툴팁처럼 선명하게). 테두리 없음 */}
            <div className="grid size-16 shrink-0 place-items-center">
              {icon ? (
                <img
                  alt=""
                  className="size-16 object-contain [image-rendering:pixelated]"
                  src={icon}
                />
              ) : null}
            </div>
            <div className="min-w-0">
              <p>[마스터 레벨 : {model.maxLevel}]</p>
              <Lines lines={model.desc} />
              {model.reqSkillId ? (
                <RequiredSkill
                  id={model.reqSkillId}
                  level={model.reqSkillLevel}
                  version={version}
                />
              ) : null}
            </div>
          </div>
          <hr className="my-2 border-[#3a414c]" />
          <p aria-label="현재 레벨">
            [현재레벨 <span className="text-[#ffcc66]">{model.level}</span>
            {model.compare !== null ? (
              <>
                {' > '}
                <span className="text-[#ffaa33]">{model.compare}</span>
              </>
            ) : null}
            ]
          </p>
          <Lines lines={model.effect} />
          <hr className="my-2 border-[#3a414c]" />
          <p className="text-[#9aa4b2]">
            {model.compare === null
              ? '휠 클릭으로 레벨 비교'
              : '휠 위로 다음 레벨, 휠 아래로 이전 레벨 · 휠 클릭으로 비교 끄기'}
          </p>
        </>
      )}
    </div>
  )
}

/** 필요 스킬 이름은 따로 읽는다(같은 상세 캐시). */
function RequiredSkill({
  id,
  level,
  version
}: {
  id: string
  level: number
  version: string
}): React.JSX.Element {
  const [name, setName] = useState(id)
  useEffect(() => {
    let active = true
    // 실패하면 ID를 그대로 보인다.
    loadSkillDetail(version, id).then(
      (d) => active && setName((d.skill.skillName ?? id).trim()),
      () => undefined
    )
    return () => {
      active = false
    }
  }, [id, version])
  return (
    <p>
      필요 스킬 : <span className="text-[#ffaa33]">{name}</span>
      {level ? ` ${level}레벨 이상` : ''}
    </p>
  )
}

function Lines({ lines }: { lines: readonly TooltipLine[] }): React.JSX.Element {
  return (
    <>
      {lines.map((line, index) => (
        <p className="min-h-5 whitespace-pre-wrap" key={index}>
          {line.map((piece, at) => (
            <Piece key={at} piece={piece} />
          ))}
        </p>
      ))}
    </>
  )
}

function Piece({ piece }: { piece: TooltipPiece }): React.JSX.Element {
  if (piece.kind === 'text') return <>{piece.text}</>
  if (piece.kind === 'emphasis') return <span className="text-[#ffaa33]">{piece.text}</span>
  const unit = piece.unit ?? ''
  if (piece.next === undefined) return <span>{piece.text + unit}</span>
  return (
    <span data-changed="true">
      <span className="text-[#ffcc66]">{piece.text + unit}</span>
      {' > '}
      <span className="text-[#ffaa33]">{piece.next + unit}</span>
    </span>
  )
}
