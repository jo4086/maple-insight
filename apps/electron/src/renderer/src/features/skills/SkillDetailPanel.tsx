import { useState } from 'react'

import type { SkillSummary } from '../../../../shared/skill-data'
import type { SkillImageData } from '../../../../shared/skill-images'
import { PanelBar, ScrollJump, SidePanel, type usePanelSplit } from '../../shared/ui/panel'

import { descText, useSkillDetails } from './skill-detail-cache'
import { SkillIconGallery } from './SkillIcon'
import { LevelStepper, LevelText, SkillMarkup } from './source/SkillSourcePanel'

type SkillDetailPanelProps = {
  action: React.ReactNode
  children?: React.ReactNode
  skill: SkillSummary | null
  images: SkillImageData | undefined
  version: string
  /** 스킬 대신 보일 내용(코어 상세) */
  override?: React.ReactNode
  /** 표 | 패널 폭 조절 손잡이(스킬 스탯 화면) */
  split?: Pick<ReturnType<typeof usePanelSplit>, 'startDrag' | 'onKeyDown' | 'reset'>
}

export function SkillDetailPanel({
  action,
  children,
  skill,
  images,
  version,
  override,
  split
}: SkillDetailPanelProps): React.JSX.Element {
  return (
    // 스킬 묶음 패널과 같은 틀: 위 고정 줄 + 패널 안에서만 스크롤(맨 위·맨 아래 이동 단추)
    <SidePanel label="스킬 상세" split={split}>
      <PanelBar title="스킬 상세" />
      <ScrollJump>
        {/* 맨 아래가 패널 끝에 붙지 않게 아래 여백 */}
        <div className="pb-6">
          {override ? (
            override
          ) : skill ? (
            <div className="mt-4">
              <strong className="block text-[17px]">{skill.skillName}</strong>
              <span className="mt-1 block font-mono text-caption text-app-muted">
                {skill.skillId}
              </span>
              {action}
              <SkillIconGallery images={images} skillName={skill.skillName} />
              <dl className="mt-5 divide-y divide-app-border text-small">
                {(
                  [
                    ['직업 ID', skill.jobId],
                    ['최대 레벨', skill.maxLevel ?? '—'],
                    ['요구 레벨', skill.reqLevel ?? '—'],
                    ['선행 스킬', skill.reqSkill ?? '—'],
                    ['선행 스킬 레벨', skill.reqSkillLevel ?? '—']
                  ] as const
                ).map(([label, value]) => (
                  <div className="grid grid-cols-[110px_1fr] py-2" key={label}>
                    <dt className="text-app-muted">{label}</dt>
                    <dd className="m-0 break-words">{value}</dd>
                  </div>
                ))}
              </dl>
              <h3 className="mt-6 text-small font-semibold">설명</h3>
              <p className="whitespace-pre-wrap break-words rounded-app border border-app-border bg-app-surface p-3 text-small leading-6 text-app-muted">
                {skill.skillDesc ? (
                  <SkillMarkup text={descText(skill.skillDesc)} vars={noVars} />
                ) : (
                  '등록된 설명이 없습니다.'
                )}
              </p>
              <SkillLevels
                key={`${version}:${skill.skillId}`}
                skillId={skill.skillId}
                version={version}
              />
              {children}
            </div>
          ) : (
            <p className="mt-4 text-small text-app-muted">목록에서 스킬을 선택하세요.</p>
          )}
        </div>
      </ScrollJump>
    </SidePanel>
  )
}

const noVars: ReadonlySet<string> = new Set()

/** 레벨별 정보: 스킬 묶음 패널과 같은 min · < · 레벨 · > · max 와 변수 색 강조 */
function SkillLevels({
  version,
  skillId
}: {
  version: string
  skillId: string
}): React.JSX.Element {
  const { details, error } = useSkillDetails(version, [skillId])
  const detail = details[skillId]
  const [value, setValue] = useState('1')
  const max = detail?.maxLevel || 1
  const level = Math.min(max, Math.max(1, Math.trunc(Number(value)) || 1))
  return (
    <section
      aria-label="레벨별 스킬 정보"
      className="mt-6 border-t border-app-border pt-4 text-small"
    >
      <h3 className="m-0 font-semibold">레벨별 스킬 정보</h3>
      {error ? (
        <p className="mt-3 text-app-danger" role="alert">
          {error}
        </p>
      ) : detail ? (
        <>
          <LevelStepper max={max} setValue={setValue} value={value} />
          <div className="rounded-app border border-app-border bg-app-surface p-3">
            <LevelText detail={detail} level={level} />
          </div>
        </>
      ) : (
        <p className="mt-3 text-app-muted">레벨 정보를 불러오는 중입니다.</p>
      )}
    </section>
  )
}
