import { useEffect, useMemo, useState } from 'react'

import type { JobGroup } from '../../../../shared/job-data'
import type { CoreCandidate } from '../../../../shared/skill-cores'
import { Select } from '../../shared/ui/select'

import { clearSkillBondCache } from './bond-model'
import { SkillIcon } from './SkillIcon'
import { SkillTooltip } from './tooltip/SkillTooltip'
import { useSkillIcons } from './use-skill-icons'

/** 직업 그룹의 직업군(전사 · 마법사 …). DB 직업이 아니면 비어 있다. */
const branchesOf = (group: JobGroup) => ('classGroup' in group ? group.classGroup : [])
const nameOf = (group: JobGroup) =>
  group.databaseMetadata?.displayName || group.representativeName || group.classKey

/** 받침에 맞는 목적격 조사(을/를) */
const objectParticle = (word: string) => {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  return code >= 0 && code <= 11171 && code % 28 ? '을' : '를'
}

type Done = { request: { jobClassKey: string; skillId: string; skillName: string }; job: string }

/**
 * 코어 점검 > 미배정 후보. 직업군 코어(40001~40005) 중 어느 직업의 5차 스킬 코어에도 없는 스킬을 골라
 * 직업에 배정한다(DB job_fifth_skill_cores, 이력 기록). 새 직업 · 리마스터 때 코드 목록을 고치지 않아도 된다.
 */
export function CoreCandidates({ version }: { version: string }): React.JSX.Element {
  const [candidates, setCandidates] = useState<CoreCandidate[] | null>(null)
  const [origin, setOrigin] = useState<'db' | 'json'>('db')
  const [jobs, setJobs] = useState<JobGroup[]>([])
  const [picked, setPicked] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [done, setDone] = useState<Done | null>(null)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    if (!version) return
    void window.api.listCoreCandidates(version).then(
      (result) => {
        if (!active) return
        setCandidates(result.candidates)
        setOrigin(result.origin)
      },
      (e: unknown) => active && setError(e instanceof Error ? e.message : String(e))
    )
    return () => {
      active = false
    }
  }, [version, reload])
  useEffect(() => {
    let active = true
    if (!version) return
    void window.api.listSkillJobs(version).then(
      (result) => active && setJobs(result.jobGroups),
      () => undefined
    )
    return () => {
      active = false
    }
  }, [version])

  const icons = useSkillIcons(
    version,
    (candidates ?? []).map((c) => ({ jobId: c.jobId, skillId: c.skillId }))
  )
  const jobsByBranch = useMemo(() => {
    const map = new Map<string, JobGroup[]>()
    for (const group of jobs)
      for (const branch of branchesOf(group)) map.set(branch, [...(map.get(branch) ?? []), group])
    return map
  }, [jobs])

  async function run(action: 'assign' | 'undo', request: Done['request'], job: string) {
    setError('')
    try {
      if (action === 'assign') await window.api.assignFifthSkillCore(request)
      else await window.api.unassignFifthSkillCore(request)
      clearSkillBondCache()
      setDone(action === 'assign' ? { request, job } : null)
      setReload((n) => n + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <section aria-label="미배정 후보" className="min-w-0 py-3">
      <p className="m-0 pb-3 text-small text-app-muted">
        직업군 코어(jobID 40001~40005) 중 어느 직업의 5차 스킬 코어에도 없는 스킬입니다. 직업을 골라
        추가하면 스킬 목록 5차 스킬 코어에 바로 보입니다(DB에 저장, 이력 기록).
      </p>
      {origin === 'json' && (
        <p className="m-0 pb-3 text-small text-app-danger">
          스킬 결합 DB를 읽지 못해 생성 데이터 기준으로 보여 줍니다. 추가는 DB 연결 후에 됩니다.
        </p>
      )}
      {error && <p className="m-0 pb-3 text-small text-app-danger">{error}</p>}
      {done && (
        <p className="m-0 flex items-center gap-2 pb-3 text-small" role="status">
          {done.job}에 「{done.request.skillName}」{objectParticle(done.request.skillName)} 5차 스킬
          코어로 추가했습니다.
          <button className="action-secondary" onClick={() => run('undo', done.request, done.job)}>
            되돌리기
          </button>
        </p>
      )}
      {!candidates ? (
        <p className="text-app-muted">불러오는 중…</p>
      ) : !candidates.length ? (
        <p className="text-app-muted">미배정 후보가 없습니다.</p>
      ) : (
        <table className="data-table min-w-[760px]">
          <thead>
            <tr>
              <th className="w-16 text-center whitespace-nowrap">아이콘</th>
              <th className="w-28">skillID</th>
              <th className="w-64">스킬 이름</th>
              <th className="w-20">jobID</th>
              <th className="w-24">직업군</th>
              <th>직업에 추가</th>
            </tr>
          </thead>
          <tbody>
            {candidates.map((c) => {
              const options = jobsByBranch.get(c.branch) ?? []
              const job = picked[c.skillId] ?? ''
              return (
                <tr key={c.skillId}>
                  <td>
                    <SkillTooltip icon={icons[c.skillId]} skillId={c.skillId} version={version}>
                      <SkillIcon src={icons[c.skillId]} />
                    </SkillTooltip>
                  </td>
                  <td className="font-mono">{c.skillId}</td>
                  <td>{c.skillName}</td>
                  <td className="font-mono">{c.jobId}</td>
                  <td>{c.branch}</td>
                  <td>
                    <span className="flex items-center gap-2">
                      <Select
                        aria-label={'직업 선택: ' + c.skillName}
                        className="w-48"
                        value={job}
                        onChange={(value) => setPicked({ ...picked, [c.skillId]: value })}
                        options={[
                          { value: '', label: c.branch + ' 직업 선택' },
                          ...options.map((group) => ({
                            value: group.classKey,
                            label: nameOf(group)
                          }))
                        ]}
                      />
                      <button
                        className="action-secondary"
                        disabled={!job || origin === 'json'}
                        onClick={() =>
                          run(
                            'assign',
                            { jobClassKey: job, skillId: c.skillId, skillName: c.skillName },
                            nameOf(options.find((g) => g.classKey === job) ?? options[0])
                          )
                        }
                      >
                        추가
                      </button>
                    </span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </section>
  )
}
