import { Link2 } from 'lucide-react'
import { Link } from 'react-router'

import type { JobGroup } from '../../../../shared/job-data'
import type { SkillSummary } from '../../../../shared/skill-data'
import type { SkillImageData } from '../../../../shared/skill-images'
import { selectingText } from '../../shared/lib/text-selection'

import { bondTitle, type BondMark, type CopyMark } from './bond-model'
import { BondStripe } from './BondStripe'
import type { visibility } from './group-model'
import { stageLabel, transcendentOf } from './skill-stage'
import { SkillIcon } from './SkillIcon'

type SkillTableProps = {
  state: ReturnType<typeof visibility>
  /** skillID → 결합 띠 */
  bonds?: Map<string, BondMark>
  /** 같은 이름 묶음 둘째 띠 */
  copies?: Map<string, CopyMark>
  /** skillID → 「차수 · 직업」 칸 문구(5차·6차 코어 하위 탭) */
  stageLabels?: Map<string, string>
  /** skillID → 「차수 · 직업」 칸에 마우스를 올리면 보일 코어 이름 */
  stageTitles?: Map<string, string>
  /** skillID → 공용 스킬 페이지의 대표 skillID(정령의 축복 등). 이름이 링크로 보인다. */
  sharedLinks?: Map<string, string>
  checked: string[]
  onCheck: (ids: string[], value: boolean) => void
  skills: SkillSummary[]
  hasFilteredSkills: boolean
  selectedStage: string
  selectedGroup: JobGroup | null
  selectedSkillId: string | undefined
  images: Record<string, SkillImageData>
  onSelectSkill: (skillId: string) => void
}

export function SkillTable({
  state,
  bonds,
  copies,
  stageLabels,
  stageTitles,
  sharedLinks,
  checked,
  onCheck,
  skills,
  hasFilteredSkills,
  selectedStage,
  selectedGroup,
  selectedSkillId,
  images,
  onSelectSkill
}: SkillTableProps): React.JSX.Element {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[900px] table-fixed border-collapse text-left text-small">
        <colgroup>
          <col className="w-10" />
          <col className="w-[96px]" />
          <col className="w-[64px]" />
          <col className="w-[280px]" />
          <col />
          <col className="w-[160px]" />
          <col className="w-[80px]" />
          <col className="w-[50px]" />
          <col className="w-[64px]" />
        </colgroup>
        <thead className="bg-app-border text-app-text">
          <tr>
            <th className="pl-3 align-middle">
              <input
                type="checkbox"
                className="block"
                aria-label="현재 페이지 전체 선택"
                checked={skills.length > 0 && skills.every((s) => checked.includes(s.skillId))}
                onChange={(e) =>
                  onCheck(
                    skills.map((s) => s.skillId),
                    e.target.checked
                  )
                }
              />
            </th>
            <th className="px-1 py-2">스킬 ID</th>
            <th className="px-0 py-2 text-center">아이콘</th>
            <th className="px-3 py-2">스킬명</th>
            <th className="px-3 py-2">묶음</th>
            <th className="px-3 py-2">차수 · 직업</th>
            <th className="px-3 py-2">invisible</th>
            <th className="px-0 py-2 text-center">타입</th>
            <th className="px-0 py-2 text-center">최대 레벨</th>
          </tr>
        </thead>
        <tbody>
          {skills.map((skill) => {
            const hidden = state.hidden.has(skill.skillId)
            const owner = state.owners.get(skill.skillId)
            const bond = bonds?.get(skill.skillId)
            const job = selectedGroup?.advancements.find(({ jobId }) => jobId === skill.jobId)
            return (
              <tr
                aria-selected={selectedSkillId === skill.skillId}
                className={`${hidden ? 'opacity-55' : ''} cursor-pointer border-b border-app-border focus-visible:outline focus-visible:outline-2 focus-visible:outline-app-accent ${selectedSkillId === skill.skillId ? 'bg-app-border/60' : 'hover:bg-app-surface-hover'}`}
                key={skill.skillId}
                tabIndex={0}
                onClick={() => {
                  if (!selectingText()) onSelectSkill(skill.skillId)
                }}
                onKeyDown={(event) => {
                  if (event.target !== event.currentTarget) return
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    onSelectSkill(skill.skillId)
                  }
                }}
              >
                <td
                  className="relative pl-3 align-middle"
                  title={bond ? bondTitle(bond) : undefined}
                >
                  <BondStripe mark={bond} />
                  <input
                    type="checkbox"
                    className="block"
                    aria-label={skill.skillName + ' 선택'}
                    checked={checked.includes(skill.skillId)}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => onCheck([skill.skillId], e.target.checked)}
                  />
                </td>
                <td className="truncate px-1 py-3 font-mono text-[10px]" title={skill.skillId}>
                  {skill.skillId}
                </td>
                <td className="px-0 py-2 text-center">
                  <SkillIcon src={images[skill.skillId]?.icon} />
                </td>
                <td className="px-3 py-3">
                  <span className="flex min-w-0 items-center gap-2">
                    {sharedLinks?.has(skill.skillId) ? (
                      <Link
                        className="flex min-w-0 items-center gap-1 font-semibold text-app-text underline decoration-app-muted underline-offset-2"
                        title={skill.skillName + ' · 공용 스킬에서 보기'}
                        to={'/skill/common?skillId=' + sharedLinks.get(skill.skillId)}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="truncate">{skill.skillName}</span>
                        <Link2
                          aria-label="공용 스킬 링크"
                          className="shrink-0 text-app-muted"
                          size={14}
                        />
                      </Link>
                    ) : copies?.get(skill.skillId)?.kind === 'invisible' ? (
                      // 같은 이름 invisible 사본: 원본 바로 아래 들여 쓴 하위 행
                      <span
                        className="flex min-w-0 items-center gap-1.5 pl-3 text-app-muted"
                        title={skill.skillName + ' · 위 스킬의 invisible 사본'}
                      >
                        <span aria-hidden="true" className="shrink-0">
                          └
                        </span>
                        <span className="truncate">{skill.skillName}</span>
                      </span>
                    ) : (
                      <span className="truncate font-semibold" title={skill.skillName}>
                        {skill.skillName}
                      </span>
                    )}
                    {hidden && <span className="shrink-0 text-caption text-app-muted">숨김</span>}
                  </span>
                </td>
                {/* 구성 1개 묶음은 단독이다. */}
                <td className="truncate px-3 py-3">
                  {owner && (
                    <Link
                      className="text-caption text-app-accent underline"
                      title={owner.name}
                      to={
                        '/skill-groups?group=' +
                        owner.key +
                        (owner.members.length === 1 ? '&view=singles' : '')
                      }
                      onClick={(e) => e.stopPropagation()}
                    >
                      {owner.members.length === 1 ? '단독' : '묶음 · ' + owner.name}
                    </Link>
                  )}
                </td>
                <td
                  className="truncate px-3 py-3 text-app-muted"
                  title={stageTitles?.get(skill.skillId)}
                >
                  {stageLabels?.get(skill.skillId) ??
                    (sharedLinks?.has(skill.skillId)
                      ? '공용'
                      : transcendentOf(selectedGroup)?.includes(skill.skillName.trim())
                        ? '초월자 · ' + selectedGroup?.representativeName
                        : job
                          ? `${skill.hyper === 1 ? '하이퍼' : stageLabel(String(job.stage))} · ${job.displayName || job.jobName || selectedGroup?.representativeName}`
                          : skill.jobId)}
                </td>
                <td
                  className={
                    'px-3 py-3 ' + (skill.invisible ? 'text-app-warning' : 'text-app-muted')
                  }
                >
                  {skill.invisible === null ? '—' : skill.invisible ? 'True' : 'False'}
                </td>
                <td
                  className="px-0 py-3 text-center text-app-muted"
                  title="액티브·패시브 분류 예정"
                >
                  —
                </td>
                <td className="px-0 py-3 text-center whitespace-nowrap">{skill.maxLevel ?? '—'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {!hasFilteredSkills && (
        <p className="py-10 text-center text-small text-app-muted">
          {selectedStage === '5' || selectedStage === '6'
            ? '이 구분의 코어 스킬을 찾지 못했습니다.'
            : '표시할 스킬이 없습니다.'}
        </p>
      )}
    </div>
  )
}
