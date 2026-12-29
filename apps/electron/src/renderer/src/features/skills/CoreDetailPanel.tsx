import { useState } from 'react'

import type { SkillSummary } from '../../../../shared/skill-data'
import type { SkillImageData } from '../../../../shared/skill-images'

import type { CoreRow } from './core-rows'
import { CoreIcon } from './CoreIcon'
import { firstSentence, useSkillDetails } from './skill-detail-cache'
import { SkillIcon } from './SkillIcon'
import { LevelStepper, LevelText, SkillMarkup } from './source/SkillSourcePanel'
import { SkillTooltip } from './tooltip/SkillTooltip'

type CoreDetailPanelProps = {
  core: CoreRow
  /** 코어 구성 스킬(사본 행 뺀 것, 목록 순서) */
  members: SkillSummary[]
  images: Record<string, SkillImageData>
  version: string
  onSelectSkill: (skillId: string) => void
}

const noVars: ReadonlySet<string> = new Set()

/**
 * 코어 상세: 인게임 코어 툴팁처럼 위에 「[스킬명] : 설명 첫 문장」(firstSentence), 아래에 같은 레벨의 스킬별 수치.
 * 레벨 조절과 변수 색은 스킬 묶음 패널과 같다(min · < · 레벨 · > · max).
 * 스킬 이름을 누르면 그 스킬 하나를 본다(목록에서 코어가 펼쳐진다).
 */
export function CoreDetailPanel({
  core,
  members,
  images,
  version,
  onSelectSkill
}: CoreDetailPanelProps): React.JSX.Element {
  const { details, error } = useSkillDetails(
    version,
    members.map((m) => m.skillId)
  )
  const [value, setValue] = useState('1')
  const max = Math.max(1, ...Object.values(details).map((d) => d.maxLevel))
  const level = Math.min(max, Math.max(1, Math.trunc(Number(value)) || 1))

  return (
    <div className="mt-4 text-small">
      <div className="flex items-center gap-3">
        <span className="w-9 shrink-0">
          <CoreIcon size={36} srcs={core.iconIds.map((id) => images[id]?.icon)} />
        </span>
        <div className="min-w-0">
          <strong className="block text-[17px]">{core.title}</strong>
          <span className="mt-1 block text-caption text-app-muted">
            {core.label} · 구성 {members.length}개
          </span>
        </div>
      </div>

      <ul className="mt-4 space-y-1 rounded-app border border-app-border bg-app-surface p-3 leading-6">
        {members.map((m) => (
          <li className="whitespace-pre-wrap break-words" key={m.skillId}>
            <button
              className="font-semibold text-app-text hover:underline"
              type="button"
              onClick={() => onSelectSkill(m.skillId)}
            >
              [{m.skillName}]
            </button>
            <span className="text-app-muted">
              {' : '}
              <SkillMarkup text={firstSentence(m.skillDesc ?? '') || '설명 없음'} vars={noVars} />
            </span>
          </li>
        ))}
      </ul>

      <section aria-label="코어 레벨별 정보" className="mt-5 border-t border-app-border pt-4">
        <h3 className="m-0 font-semibold">레벨별 코어 정보</h3>
        <LevelStepper max={max} setValue={setValue} value={value} />
        {error && (
          <p className="text-app-danger" role="alert">
            {error}
          </p>
        )}
        <ul className="divide-y divide-app-border">
          {members.map((m) => {
            const detail = details[m.skillId]
            return (
              <li className="flex gap-3 py-3" key={m.skillId}>
                <span className="shrink-0">
                  <SkillTooltip
                    icon={images[m.skillId]?.icon}
                    skillId={m.skillId}
                    version={version}
                  >
                    <SkillIcon src={images[m.skillId]?.icon} />
                  </SkillTooltip>
                </span>
                <div className="min-w-0">
                  <button
                    className="font-semibold hover:underline"
                    type="button"
                    onClick={() => onSelectSkill(m.skillId)}
                  >
                    {m.skillName}
                  </button>
                  <div className="mt-1 text-app-muted">
                    {detail ? (
                      <LevelText
                        detail={detail}
                        level={Math.min(level, detail.maxLevel || 1)}
                        showRaw={false}
                      />
                    ) : (
                      '불러오는 중…'
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
