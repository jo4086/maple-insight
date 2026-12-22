import { AlertTriangle, Download, Layers, Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'

import type { JobDataSnapshot, JobGroup } from '../../../../shared/job-data'
import type { SkillSummary } from '../../../../shared/skill-data'
import type { LinkSkill } from '../../../../shared/skill-groups'
import type {
  InstalledClientVersion,
  SkillImageData,
  SkillImageExtractionProgress
} from '../../../../shared/skill-images'
import { getErrorMessage } from '../../shared/lib/error-message'

import { orderByBonds, useSkillBonds } from './bond-model'
import { filterSkills, listVisibilityAction, visibility } from './group-model'
import { stageLabel, stages } from './skill-stage'
import { SkillDetailPanel } from './SkillDetailPanel'
import { SkillJobSidebar } from './SkillJobSidebar'
import { SkillTable } from './SkillTable'
import { useSkillGroups } from './useSkillGroups'
import { zeroStageHidden, zeroStageRule } from './zero-stage'

const pageSize = 30

/**
 * 화면을 옮겼다 돌아와도 바로 보이도록 마지막 조회 결과를 기억한다.
 * 다시 들어오면 기억한 값을 먼저 보여 주고 최신 값을 다시 받아 바꾼다. 숨김 상태는 매번 DB에서 읽는다.
 */
const jobDataCache = new Map<string, JobDataSnapshot>()
const skillDataCache = new Map<string, SkillSummary[]>()

function skillCacheKey(version: string, jobIds: readonly string[]): string {
  return `${version}|${[...jobIds].sort().join(',')}`
}

export function SkillListView({ version }: { version: string }): React.JSX.Element {
  const [params, setParams] = useSearchParams()
  const [jobs, setJobs] = useState<JobDataSnapshot | null>(null)
  const [skills, setSkills] = useState<SkillSummary[]>([])
  const [jobError, setJobError] = useState('')
  const [skillError, setSkillError] = useState('')
  const [loadingSkills, setLoadingSkills] = useState(false)
  const [images, setImages] = useState<Record<string, SkillImageData>>({})
  const [imageRevision, setImageRevision] = useState(0)
  const [imageError, setImageError] = useState('')
  const [extractingJobId, setExtractingJobId] = useState<string | null>(null)
  const [extractNotice, setExtractNotice] = useState<{
    jobId: string
    message: string
    error: boolean
  } | null>(null)
  const [extractingAll, setExtractingAll] = useState(false)
  const [allProgress, setAllProgress] = useState<SkillImageExtractionProgress | null>(null)
  const [allNotice, setAllNotice] = useState<{ message: string; error: boolean } | null>(null)
  const isExtracting = Boolean(extractingJobId) || extractingAll
  const [clientVersion, setClientVersion] = useState<InstalledClientVersion | null>(null)
  const clientVersionMismatch =
    clientVersion?.status === 'detected' && Boolean(version) && clientVersion.version !== version
  const clientLabel = clientVersion?.status === 'detected' ? clientVersionLabel(clientVersion) : ''
  const [skillSearch, setSkillSearch] = useState(params.get('skillId') ?? '')
  const [selectedSkillId, setSelectedSkillId] = useState('')
  const [page, setPage] = useState(1)

  const selectedGroup = useMemo(() => {
    if (!jobs) return null
    return (
      jobs.jobGroups.find((group) => group.representativeJobId === params.get('jobId')) ??
      jobs.jobGroups.find((group) =>
        group.advancements.some((row) => row.jobId === params.get('jobId'))
      ) ??
      jobs.jobGroups[0] ??
      null
    )
  }, [jobs, params])
  const selectedStage = params.get('stage') ?? 'all'
  const availableStages = selectedGroup ? stages(selectedGroup) : []
  const { data, busy, status, run } = useSkillGroups(version)
  const [showHidden, setShowHidden] = useState(false)
  const [hideInvisible, setHideInvisible] = useState(false)
  const [onlyEmpty, setOnlyEmpty] = useState(false)
  const [checked, setChecked] = useState<string[]>([])
  const [links, setLinks] = useState<LinkSkill[] | null>(null)
  useEffect(() => {
    let active = true
    // 링크 DB를 못 읽으면 0차 규칙 없이 보인다.
    void window.api.listLinkSkills().then(
      (result) => active && setLinks(result),
      () => undefined
    )
    return () => {
      active = false
    }
  }, [])
  const zero = useMemo(
    () => (selectedGroup && links ? zeroStageRule(selectedGroup, links) : null),
    [selectedGroup, links]
  )
  const saved = useMemo(
    () => visibility(data ?? { groups: [], hidden: [], candidates: [] }),
    [data]
  )
  // 목록의 숨김 = 개별 제외(인게임에서 안 보이는 스킬) + 0차 규칙(자기 링크·주스탯 엘리멘탈 하모니만 보임).
  // 묶음 숨김(계산 무관)은 목록에서 쓰지 않는다(사용자 결정 2026-12-20).
  const excluded = useMemo(() => new Set(data?.hidden.map((s) => s.skillId)), [data])
  const state = useMemo(
    () => ({ ...saved, hidden: zeroStageHidden(excluded, skills, zero) }),
    [saved, excluded, skills, zero]
  )
  const matches = useMemo(() => {
    if (!selectedGroup) return []
    const matchingJobIds = new Set(
      selectedStage === 'all' || selectedStage === 'hyper'
        ? selectedGroup.advancements.map(({ jobId }) => jobId)
        : selectedGroup.advancements
            .filter(({ stage }) => String(stage) === selectedStage)
            .map(({ jobId }) => jobId)
    )
    const query = skillSearch.trim().toLocaleLowerCase()
    const named = zero
      ? skills.map((skill) => {
          const name = zero.jobIds.has(skill.jobId) && zero.names.get(skill.skillId)
          return name ? { ...skill, skillName: name } : skill
        })
      : skills
    return named.filter(
      (skill) =>
        matchingJobIds.has(skill.jobId) &&
        (selectedStage === 'all' ||
          (selectedStage === 'hyper' ? skill.hyper === 1 : skill.hyper !== 1)) &&
        (!query ||
          skill.skillId.includes(query) ||
          skill.skillName.toLocaleLowerCase().includes(query))
    )
  }, [selectedGroup, selectedStage, skillSearch, skills, zero])
  const { filteredSkills, hiddenCount, invisibleCount } = useMemo(
    () => filterSkills(data ? matches : [], state.hidden, showHidden, hideInvisible, onlyEmpty),
    [data, matches, state, showHidden, hideInvisible, onlyEmpty]
  )
  // 6차 결합: 대표 아래 구성이 연달아 오게 놓는다(쪽 나누기 전).
  const allBonds = useSkillBonds()
  const sixthBonds = useMemo(() => allBonds.filter((b) => b.tier === 'sixth'), [allBonds])
  const bonded = useMemo(
    () => orderByBonds(filteredSkills, (s) => s.skillId, sixthBonds),
    [filteredSkills, sixthBonds]
  )
  const picked = filteredSkills.filter((s) => checked.includes(s.skillId))
  function changeVisibility(rows: SkillSummary[], hide: boolean) {
    const action = listVisibilityAction(rows, saved.owners, excluded, hide)
    const grouped = rows.filter((r) => !excluded.has(r.skillId) && saved.owners.has(r.skillId))
    if (
      hide &&
      grouped.length &&
      !window.confirm(
        '선택한 스킬 중 ' +
          grouped.length +
          '개는 묶음에 들어 있습니다. 묶음에서 빼고 숨길까요?\n(숨김은 인게임에서 안 보이는 스킬에만 씁니다.)'
      )
    )
      return
    setChecked([])
    void run(action)
  }
  const pageCount = Math.max(1, Math.ceil(filteredSkills.length / pageSize))
  const visibleSkills = useMemo(
    () => bonded.rows.slice((page - 1) * pageSize, page * pageSize),
    [bonded, page]
  )
  const selectedSkill =
    filteredSkills.find((skill) => skill.skillId === selectedSkillId) ?? bonded.rows[0] ?? null

  useEffect(() => {
    let active = true
    setJobs(jobDataCache.get(version) ?? null)
    setJobError('')
    if (!version) return
    void window.api.listJobData(version).then(
      (result) => {
        jobDataCache.set(version, result)
        if (active) setJobs(result)
      },
      (error: unknown) => {
        if (active) setJobError(getErrorMessage(error))
      }
    )
    return () => {
      active = false
    }
  }, [version])

  useEffect(() => {
    let active = true
    const jobIds = selectedGroup
      ? [...new Set(selectedGroup.advancements.map(({ jobId }) => jobId))]
      : []
    const cacheKey = skillCacheKey(version, jobIds)
    const cachedSkills = skillDataCache.get(cacheKey)
    setSkills(cachedSkills ?? [])
    setSkillError('')
    setLoadingSkills(Boolean(selectedGroup) && !cachedSkills)
    if (selectedGroup) {
      void window.api
        .listSkillData({ version, jobIds })
        .then(
          (result) => {
            skillDataCache.set(cacheKey, result)
            if (active) setSkills(result)
          },
          (error: unknown) => {
            if (active) setSkillError(getErrorMessage(error))
          }
        )
        .finally(() => {
          if (active) setLoadingSkills(false)
        })
    }
    return () => {
      active = false
    }
  }, [selectedGroup, version])

  useEffect(() => {
    setChecked([])
    setPage(1)
    setSelectedSkillId(params.get('skillId') ?? '')
  }, [
    params,
    selectedGroup,
    selectedStage,
    skillSearch,
    showHidden,
    hideInvisible,
    onlyEmpty,
    data
  ])

  useEffect(() => {
    let active = true
    setImages({})
    setImageError('')
    if (visibleSkills.length > 0) {
      void window.api
        .listSkillImages({
          version,
          identities: visibleSkills.map(({ jobId, skillId }) => ({ jobId, skillId }))
        })
        .then(
          (result) => {
            if (active) setImages(Object.fromEntries(result.map((image) => [image.skillId, image])))
          },
          (error: unknown) => {
            if (active) setImageError(getErrorMessage(error))
          }
        )
    }
    return () => {
      active = false
    }
  }, [visibleSkills, imageRevision, version])

  useEffect(() => {
    let active = true
    void window.api.getInstalledClientVersion().then(
      (result) => {
        if (active) setClientVersion(result)
      },
      (error: unknown) => {
        if (active) setClientVersion({ status: 'unknown', reason: getErrorMessage(error) })
      }
    )
    return () => {
      active = false
    }
  }, [])

  /** 추출은 설치된 클라이언트를 읽어 선택 버전 폴더에 저장하므로, 버전이 다르면 섞이기 전에 확인한다. */
  const confirmClientVersion = (): boolean =>
    !clientVersionMismatch ||
    window.confirm(
      `설치된 클라이언트는 ${clientLabel}인데 선택한 버전은 ${version}입니다.\n` +
        `계속하면 ${clientLabel} 이미지가 ${version} 폴더에 저장됩니다. 계속할까요?`
    )

  const extractAll = async (): Promise<void> => {
    if (!version || isExtracting || !confirmClientVersion()) return
    setExtractingAll(true)
    setAllNotice(null)
    setAllProgress(null)
    const unsubscribe = window.api.onSkillImageExtractionProgress((progress) => {
      if (progress.version === version) setAllProgress(progress)
    })
    try {
      const result = await window.api.extractAllSkillImages({ version })
      setAllNotice({
        message: `전체 ${result.jobs}개 IMG 처리 · 새 이미지 ${result.created}개 · 기존 이미지 ${result.reused}개 재사용 · 원본 누락 ${result.missing}개 · 실패 ${result.failed}개`,
        error: result.failed > 0
      })
      setImageRevision((current) => current + 1)
    } catch (error) {
      setAllNotice({ message: getErrorMessage(error), error: true })
    } finally {
      unsubscribe()
      setExtractingAll(false)
      setAllProgress(null)
    }
  }

  const extractSelectedGroup = async (): Promise<void> => {
    if (!selectedGroup || isExtracting || !confirmClientVersion()) return
    const jobId = selectedGroup.representativeJobId
    setExtractingJobId(jobId)
    setExtractNotice(null)
    try {
      const result = await window.api.extractSkillImages({ version, representativeJobId: jobId })
      setExtractNotice({
        jobId,
        message: `${result.jobs}개 전직 처리 · 새 이미지 ${result.created}개 · 기존 이미지 ${result.reused}개 재사용 · 원본 누락 ${result.missing}개`,
        error: false
      })
      setImageRevision((current) => current + 1)
    } catch (error) {
      setExtractNotice({ jobId, message: getErrorMessage(error), error: true })
    } finally {
      setExtractingJobId(null)
    }
  }

  const selectGroup = (group: JobGroup, stage = 'all'): void => {
    if (params.has('skillId')) setSkillSearch('')
    const next = new URLSearchParams()
    next.set('jobId', group.representativeJobId)
    if (stage !== 'all') next.set('stage', stage)
    setParams(next)
  }

  return (
    <div className="grid min-h-[calc(100vh-65px)] grid-cols-[220px_minmax(360px,1fr)_310px] border-t border-app-border max-[1199px]:grid-cols-[190px_minmax(0,1fr)] max-[767px]:grid-cols-1">
      <SkillJobSidebar
        jobError={jobError}
        jobs={jobs}
        onSelectGroup={selectGroup}
        selectedGroup={selectedGroup}
        selectedStage={selectedStage}
      />

      <section aria-label="스킬 목록" className="relative min-w-0 p-4 max-[1199px]:border-r-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-app-border pb-4">
          <div className="flex items-center gap-2">
            <strong className="mr-2 text-[18px] text-app-text">
              {selectedGroup?.representativeName ?? '스킬 목록'}
            </strong>
            <span className="text-caption text-app-muted">{version || '버전 미선택'}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              className="action-secondary inline-flex items-center gap-2"
              disabled={!version || isExtracting}
              type="button"
              onClick={() => void extractAll()}
            >
              <Layers aria-hidden="true" size={15} />
              {extractingAll ? '전체 추출 중…' : '전체 이미지 추출'}
            </button>
            <button
              className="action-primary inline-flex items-center gap-2"
              disabled={!selectedGroup || isExtracting}
              type="button"
              onClick={() => void extractSelectedGroup()}
            >
              <Download aria-hidden="true" size={15} />
              {extractingJobId ? '이미지 추출 중…' : '선택 직업 이미지 추출'}
            </button>
          </div>
        </div>
        <ClientVersionStatus clientVersion={clientVersion} mismatch={clientVersionMismatch} />
        {extractingAll && <SkillExtractionProgress progress={allProgress} />}
        {allNotice && !extractingAll && (
          <p
            className={`mt-3 text-small ${allNotice.error ? 'text-app-danger' : 'text-app-muted'}`}
            role="status"
          >
            {allNotice.message}
          </p>
        )}
        {extractNotice && extractNotice.jobId === selectedGroup?.representativeJobId && (
          <p
            className={`mt-3 text-small ${extractNotice.error ? 'text-app-danger' : 'text-app-muted'}`}
            role="status"
          >
            {extractNotice.message}
          </p>
        )}
        {imageError && (
          <p className="mt-3 text-small text-app-danger" role="alert">
            {imageError}
          </p>
        )}
        <div
          aria-label="차수 필터"
          className="flex flex-wrap gap-1 border-b border-app-border py-4"
        >
          {['all', ...availableStages].map((stage) => (
            <button
              aria-pressed={selectedStage === stage}
              className={`rounded-md border px-3 py-1.5 text-small font-semibold ${selectedStage === stage ? 'border-app-accent bg-app-accent text-app-accent-contrast' : 'border-app-border-strong bg-app-input text-app-muted hover:text-app-text'}`}
              key={stage}
              type="button"
              onClick={() => selectedGroup && selectGroup(selectedGroup, stage)}
            >
              {stage === 'all' ? '전체' : stageLabel(stage)}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 py-4">
          <strong className="text-body">
            스킬 목록 <span className="text-app-muted">총 {filteredSkills.length}개</span>
          </strong>
          <label className="relative block min-w-[200px] flex-1 max-w-[280px]">
            <span className="sr-only">스킬명 또는 스킬 ID 검색</span>
            <input
              className="h-9 w-full rounded-lg border border-app-border-strong bg-app-input pr-9 pl-3 text-small"
              placeholder="스킬명 / 스킬ID 검색..."
              value={skillSearch}
              onChange={(event) => setSkillSearch(event.target.value)}
            />
            <Search
              aria-hidden="true"
              className="absolute top-2.5 right-3 text-app-muted"
              size={15}
            />
          </label>
        </div>
        {status}
        {data && (
          <>
            {/* 필터와 선택 동작을 한 줄에 두어 스킬을 고를 때 표가 밀리지 않는다. */}
            <div className="flex min-h-11 flex-wrap items-center gap-3 pb-3 text-small text-app-muted">
              <span>숨김 {hiddenCount}개</span>
              <span>invisible {invisibleCount}개</span>
              <label>
                <input
                  type="checkbox"
                  checked={showHidden}
                  onChange={(e) => setShowHidden(e.target.checked)}
                />{' '}
                숨김 항목 보기
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={hideInvisible}
                  onChange={(e) => setHideInvisible(e.target.checked)}
                />{' '}
                invisible 숨기기
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={onlyEmpty}
                  onChange={(e) => setOnlyEmpty(e.target.checked)}
                />{' '}
                설명 없음만
              </label>
              <div
                data-selection-actions
                className="ml-auto flex items-center gap-2 [&_button]:h-8 [&_button]:px-3 [&_button]:py-0"
              >
                <span
                  aria-live="polite"
                  className={picked.length ? 'font-semibold text-app-text' : ''}
                >
                  선택 {picked.length}개
                </span>
                <button
                  className="action-secondary"
                  disabled={busy || !picked.length}
                  type="button"
                  onClick={() => changeVisibility(picked, true)}
                >
                  숨기기
                </button>
                <button
                  className="action-secondary"
                  disabled={busy || !picked.length}
                  type="button"
                  onClick={() => changeVisibility(picked, false)}
                >
                  보이기
                </button>
                <button
                  className="action-secondary"
                  disabled={!picked.length}
                  type="button"
                  onClick={() => setChecked([])}
                >
                  선택 해제
                </button>
              </div>
            </div>
          </>
        )}
        {skillError && (
          <p className="text-small text-app-danger" role="alert">
            {skillError}
          </p>
        )}
        {loadingSkills && <p className="text-small text-app-muted">스킬을 불러오는 중입니다.</p>}
        {data && !loadingSkills && !skillError && (
          <SkillTable
            state={state}
            bonds={bonded.marks}
            checked={checked}
            onCheck={(ids, value) =>
              setChecked((current) =>
                value
                  ? [...new Set([...current, ...ids])]
                  : current.filter((id) => !ids.includes(id))
              )
            }
            hasFilteredSkills={filteredSkills.length > 0}
            images={images}
            onSelectSkill={setSelectedSkillId}
            selectedGroup={selectedGroup}
            selectedSkillId={selectedSkill?.skillId}
            selectedStage={selectedStage}
            skills={visibleSkills}
          />
        )}
        {pageCount > 1 && (
          <nav
            aria-label="스킬 페이지"
            className="mt-5 flex items-center justify-end gap-2 text-small"
          >
            <button
              className="action-secondary"
              disabled={page === 1}
              type="button"
              onClick={() => setPage(page - 1)}
            >
              이전
            </button>
            <span>
              {page} / {pageCount}
            </span>
            <button
              className="action-secondary"
              disabled={page === pageCount}
              type="button"
              onClick={() => setPage(page + 1)}
            >
              다음
            </button>
          </nav>
        )}
      </section>

      <SkillDetailPanel
        action={
          selectedSkill && (
            <button
              className="action-secondary mt-2"
              disabled={busy}
              onClick={() =>
                changeVisibility([selectedSkill], !state.hidden.has(selectedSkill.skillId))
              }
            >
              {state.hidden.has(selectedSkill.skillId) ? '보이기' : '숨기기'}
            </button>
          )
        }
        images={selectedSkill ? images[selectedSkill.skillId] : undefined}
        skill={selectedSkill}
        version={version}
      />
    </div>
  )
}

function clientVersionLabel(
  clientVersion: Extract<InstalledClientVersion, { status: 'detected' }>
): string {
  return clientVersion.server === 'test'
    ? `테스트 서버 ${clientVersion.version}`
    : clientVersion.version
}

function ClientVersionStatus({
  clientVersion,
  mismatch
}: {
  clientVersion: InstalledClientVersion | null
  mismatch: boolean
}): React.JSX.Element | null {
  if (!clientVersion) return null
  if (clientVersion.status === 'unknown')
    return (
      <p className="mt-3 text-small text-app-muted" role="status">
        설치된 클라이언트 버전을 확인하지 못했습니다: {clientVersion.reason}
      </p>
    )
  const loggedAt = new Date(clientVersion.loggedAt).toLocaleString('ko-KR')
  if (!mismatch)
    return (
      <p className="mt-3 text-small text-app-muted" role="status">
        설치된 클라이언트 {clientVersionLabel(clientVersion)} · 패처 기록 {loggedAt}
      </p>
    )
  return (
    <p
      className="mt-3 flex items-start gap-2 rounded-lg border border-app-warning-border bg-app-warning-bg px-3 py-2 text-small text-app-warning"
      role="alert"
    >
      <AlertTriangle aria-hidden="true" className="mt-0.5 shrink-0" size={15} />
      <span>
        설치된 클라이언트는 {clientVersionLabel(clientVersion)}입니다(패처 기록 {loggedAt}). 이미지
        추출은 설치된 클라이언트를 읽으므로, 선택한 버전과 다르면 다른 버전 이미지가 이 버전 폴더에
        섞입니다.
      </span>
    </p>
  )
}

function SkillExtractionProgress({
  progress
}: {
  progress: SkillImageExtractionProgress | null
}): React.JSX.Element {
  const loading = !progress || progress.phase === 'loading' || progress.totalJobs === 0
  const percent = loading ? 0 : Math.min(100, (progress.processedJobs / progress.totalJobs) * 100)

  return (
    <section
      aria-label="전체 이미지 추출 진행"
      className="mt-3 rounded-[9px] border border-app-info-border bg-app-info-bg p-4"
    >
      <div className="flex items-center justify-between gap-4">
        <span className="page-eyebrow">
          {loading
            ? '원본 WZ·팩 불러오는 중'
            : `EXTRACTING · ${progress.processedJobs}/${progress.totalJobs}`}
        </span>
        <strong className="text-body text-app-info">
          {loading ? '…' : `${percent.toFixed(1)}%`}
        </strong>
      </div>
      <div
        aria-valuemax={100}
        aria-valuemin={0}
        aria-valuenow={Math.round(percent)}
        className="mt-3 h-2 overflow-hidden rounded-full bg-app-border"
        role="progressbar"
      >
        <div
          className={`h-full rounded-full bg-app-info transition-[width] ${loading ? 'w-1/4 animate-pulse' : ''}`}
          style={loading ? undefined : { width: `${percent}%` }}
        />
      </div>
      {progress && !loading && (
        <p className="section-description mt-2">
          현재 {progress.currentJobId ?? '-'} · 새 이미지 {progress.created}개 · 재사용{' '}
          {progress.reused}개 · 누락 {progress.missing}개 · 실패 {progress.failed}개
        </p>
      )}
    </section>
  )
}
