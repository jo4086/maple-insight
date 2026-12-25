import { useContext } from 'react'

import { useSkillBondData } from './bond-model'
import { jobIdOf, reviewParts } from './review-parts'
import { SkillInspectContext } from './skill-inspect'
import { InspectButtons } from './SkillCompareArea'
import { SkillIcon } from './SkillIcon'
import { useSkillIcons } from './use-skill-icons'

/** 스킬 이름 칸: 이름과 정보 보기 · 비교(코어 점검 다른 표와 같은 버튼) */
function NameCell({ name, skillId }: { name: string; skillId: string }) {
  return (
    <span className="flex items-center justify-between gap-2">
      <span className="truncate" title={name}>
        {name}
      </span>
      <InspectButtons skillId={skillId} />
    </span>
  )
}

/**
 * 코어 점검 > 확인 필요(2026-12-25 사용자). 추론이 확신하지 못한 부속(설명 없이 아이콘만 다름 등)을
 * 부모와 부속을 한 줄에 놓고 본다(아이콘은 다른 표와 같은 크기). 지금 처리(부속으로 보임)는 생성 JSON 규칙 그대로다.
 */
export function ReviewParts({ version }: { version: string }): React.JSX.Element {
  const selection = useContext(SkillInspectContext)?.selection
  const rows = reviewParts(useSkillBondData(version).sixthParts)
  const icons = useSkillIcons(
    version,
    rows.flatMap((r) => [
      { jobId: jobIdOf(r.parentId), skillId: r.parentId },
      { jobId: jobIdOf(r.skillId), skillId: r.skillId }
    ])
  )
  return (
    <section aria-label="확인 필요" className="py-3">
      <p className="m-0 pb-3 text-small text-app-muted">
        추론이 확신하지 못한 부속입니다. 부모와 부속을 비교해 부속으로 둘지 판단합니다.
      </p>
      {!rows.length ? (
        <p className="text-app-muted">확인할 항목이 없습니다.</p>
      ) : (
        <table className="data-table min-w-[1448px]">
          <thead>
            <tr>
              <th className="w-24">직업</th>
              <th className="w-16 text-center whitespace-nowrap">아이콘</th>
              <th className="w-28">부모 skillID</th>
              <th className="w-80">부모 스킬</th>
              <th className="w-16 text-center whitespace-nowrap">아이콘</th>
              <th className="w-28">부속 skillID</th>
              <th className="w-96">부속 스킬</th>
              <th className="w-48">사유</th>
              <th>지금 처리</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                aria-selected={selection === r.parentId || selection === r.skillId}
                key={r.parentId + ':' + r.skillId}
              >
                <td>{r.jobName}</td>
                <td>
                  <SkillIcon src={icons[r.parentId]} />
                </td>
                <td className="font-mono">{r.parentId}</td>
                <td>
                  <NameCell name={r.parentName} skillId={r.parentId} />
                </td>
                <td>
                  <SkillIcon src={icons[r.skillId]} />
                </td>
                <td className="font-mono">{r.skillId}</td>
                <td>
                  <NameCell name={r.skillName} skillId={r.skillId} />
                </td>
                <td className="text-app-warning">{r.note}</td>
                <td className="text-app-muted">{r.show ? '부속으로 보임' : '숨김'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
