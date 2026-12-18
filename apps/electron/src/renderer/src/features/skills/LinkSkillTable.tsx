import { Fragment, useState } from 'react'

import type { LinkSkill } from '../../../../shared/skill-groups'
import { selectingText } from '../../shared/lib/text-selection'

const roles = { owner: '본인용', merged: '합산', receiver: '링크용', dummy: '더미' }
const roleClass = {
  owner: 'text-app-accent',
  merged: 'font-semibold text-app-info',
  receiver: 'text-app-info',
  dummy: 'text-app-muted line-through'
}

/**
 * 링크 스킬 관계. 보유 직업 0차 jobID의 본인용(owner)과 80만번대 링크용(receiver)을 한 행에 잇는다.
 * 같은 이름이라도 3레벨 초월 효과가 달라(예: 데들리 인스팅트 본인용만 데미지 증가) 묶지 않고 관계로 둔다.
 * 모험가·시그너스·레지스탕스 공용 링크는 직업별 링크 레벨(receiver)을 합산(merged) skillID 하나로 합친다.
 * 더미(dummy)는 관계만 남긴 쓰이지 않는 skillID라 링크용 열에서 뺀다.
 */
export function LinkSkillTable({
  links,
  inspect,
  selection
}: {
  links: LinkSkill[]
  inspect: (skillId: string) => void
  selection?: string
}): React.JSX.Element {
  const [expanded, setExpanded] = useState<string[]>([])
  const ids = (link: LinkSkill, ...wanted: (keyof typeof roles)[]) =>
    wanted.flatMap((role) => link.members.filter((m) => m.role === role).map((m) => m.skillId))
  return (
    <table className="w-full min-w-[780px] table-fixed text-left [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-3">
      <thead className="sticky top-0 z-10 bg-app-surface-2 text-app-muted">
        <tr>
          <th className="w-28">직업군</th>
          <th className="w-36">직업</th>
          <th>링크 스킬</th>
          <th>본인용 skillID</th>
          <th>링크용 skillID</th>
          <th className="w-28">구성</th>
        </tr>
      </thead>
      <tbody>
        {links.map((link) => {
          const open = expanded.includes(link.name)
          const toggle = () =>
            setExpanded(open ? expanded.filter((n) => n !== link.name) : [...expanded, link.name])
          return (
            <Fragment key={link.name}>
              <tr
                onClick={(e) => {
                  if (!selectingText() && !(e.target as Element).closest('button')) toggle()
                }}
                className={
                  'cursor-pointer border-b border-app-border ' +
                  (open ? 'bg-app-accent-bg' : 'hover:bg-app-surface-hover')
                }
              >
                <td className="text-app-muted">{link.jobGroup}</td>
                <td>{link.job}</td>
                <td className="font-semibold">{link.name}</td>
                <td className="truncate font-mono">{ids(link, 'owner').join(', ')}</td>
                <td className="truncate font-mono">{ids(link, 'merged', 'receiver').join(', ')}</td>
                <td>
                  <button className="text-app-accent" aria-expanded={open} onClick={toggle}>
                    {open ? '접기' : '펼치기'} · {link.members.length}
                  </button>
                </td>
              </tr>
              {open && (
                <tr>
                  <td colSpan={6} className="py-0! pr-0! pl-0!">
                    <div
                      data-link-members
                      className="border border-r-0 border-app-border-strong bg-app-bg"
                    >
                      {link.members.map((m) => (
                        <div
                          data-selectable
                          key={m.skillId}
                          className="grid h-9 grid-cols-[72px_96px_minmax(160px,1fr)_96px_minmax(80px,1fr)_120px] items-center gap-2 border-b border-app-border pl-3 last:border-0"
                        >
                          <span className={roleClass[m.role]}>{roles[m.role]}</span>
                          <span className="font-mono">{m.skillId}</span>
                          <span>{m.skillName}</span>
                          <span className="text-app-muted">jobID {m.jobId}</span>
                          <span className="text-app-muted">{m.variant ?? ''}</span>
                          <button
                            data-inspect
                            aria-pressed={selection === m.skillId}
                            className="mr-2 justify-self-end whitespace-nowrap px-3 py-1.5 hover:bg-app-surface-hover aria-pressed:bg-app-accent aria-pressed:text-app-accent-contrast"
                            onClick={() => inspect(m.skillId)}
                          >
                            정보 보기
                          </button>
                        </div>
                      ))}
                    </div>
                  </td>
                </tr>
              )}
            </Fragment>
          )
        })}
      </tbody>
    </table>
  )
}
