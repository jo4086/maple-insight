import { AlertTriangle, Calculator, Download, Layers, Search } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'

import type { JobGroup, SkillJobList } from '../../../../shared/job-data'
import type { SkillSummary } from '../../../../shared/skill-data'
import type { LinkSkill } from '../../../../shared/skill-groups'
import type {
  InstalledClientVersion,
  SkillImageData,
  SkillImageExtractionProgress
} from '../../../../shared/skill-images'
import { getErrorMessage } from '../../shared/lib/error-message'
import { PageTabs } from '../../shared/ui/page'
import { panelColumns, usePanelSplit } from '../../shared/ui/panel'

import { orderByBonds, partPinned, useSkillBondData, withLinks, withParts } from './bond-model'
import { coreItems, coreSelection } from './core-rows'
import { CORE_TABS, coreTab, coreTabRows } from './core-tabs'
import { CoreDetailPanel } from './CoreDetailPanel'
import { filterSkills, listVisibilityAction, visibility } from './group-model'
import { stageLabel, stages, transcendentOf } from './skill-stage'
import { SkillDetailPanel } from './SkillDetailPanel'
import { SkillJobSidebar } from './SkillJobSidebar'
import { nameKey, type HyperSummary } from '../../../../shared/hyper-rankers'
import { useHyperPicks } from './hyper-picks'
import { HyperRankerBar } from './HyperRankerBar'
import { SkillTable } from './SkillTable'
import { useSkillGroups } from './useSkillGroups'
import { listMemory, statsMemory } from './view-memory'
import { viewPaths } from '../../routes/paths'
import {
  sharedSkillPath,
  ZERO_ALWAYS,
  ZERO_SHARED,
  zeroStageHidden,
  zeroStageRule
} from './zero-stage'

const pageSize = 30

const LIST_FILTERS_KEY = 'maple.skill-list.filters'
type ListFilters = { showHidden: boolean; hideInvisible: boolean; onlyEmpty: boolean }
function readListFilters(): ListFilters {
  const base = { showHidden: false, hideInvisible: false, onlyEmpty: false }
  try {
    return {
      ...base,
      ...(JSON.parse(localStorage.getItem(LIST_FILTERS_KEY) ?? '{}') as Partial<ListFilters>)
    }
  } catch {
    return base
  }
}
/** 코어 스킬 jobID: 5차 공용·강화(40000), 5차 직업군(40001~40005), 6차 공용·강화(50000) */
const CORE_JOB_IDS = ['40000', '40001', '40002', '40003', '40004', '40005', '50000']

/**
 * 화면을 옮겼다 돌아와도 바로 보이도록 마지막 조회 결과를 기억한다.
 * 다시 들어오면 기억한 값을 먼저 보여 주고 최신 값을 다시 받아 바꾼다. 숨김 상태는 매번 DB에서 읽는다.
 */
const jobDataCache = new Map<string, SkillJobList>()
const skillDataCache = new Map<string, SkillSummary[]>()

function skillCacheKey(version: string, jobIds: readonly string[]): string {
  return `${version}|${[...jobIds].sort().join(',')}`
}

// 다른 화면에 다녀와도 스킬 목록을 그대로 둔다(직업 · 차수 · 코어 탭 · 고른 스킬 · 펼친 코어와 부속): view-memory.ts

/** 직업 목록 열 폭(px) */
const JOB_LIST_WIDTH = 250

export function SkillListView({ version }: { version: string }): React.JSX.Element {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  // 처음 들어올 때 한 번만 되살린다(이후 매개변수 변화에는 반응하지 않는다).
  const restoredOnce = useRef(false)
  useEffect(() => {
    if (restoredOnce.current) return
    restoredOnce.current = true
    if (!params.toString() && listMemory.params)
      setParams(new URLSearchParams(listMemory.params), { replace: true })
  }, [params, setParams])
  useEffect(() => {
    if (params.toString()) listMemory.params = params.toString()
  }, [params])
  // 되살린 목록 매개변수(처음 들어올 때). 매개변수가 그대로인 동안은 데이터가 늦게 와도 고른 스킬을 되살린다.
  const restoredParams = useRef(listMemory.params)
  const [jobs, setJobs] = useState<SkillJobList | null>(null)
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
  useEffect(() => {
    if (selectedSkillId) listMemory.skillId = selectedSkillId
  }, [selectedSkillId])
  // 5차 강화 코어(jobID 40000)는 직업 jobID에 없어서 따로 읽고, 직업의 코어 6개만 5차에 붙인다.
  const [coreSkills, setCoreSkills] = useState<SkillSummary[]>([])
  const bondData = useSkillBondData(version)
  const dummySet = useMemo(() => new Set(bondData.dummies ?? []), [bondData])
  const [page, setPage] = useState(1)

  const selectedGroup = useMemo(() => {
    if (!jobs) return null
    return (
      jobs.jobGroups.find((group) => group.representativeJobId === params.get('jobId')) ??
      jobs.jobGroups.find((group) =>
        group.advancements.some((row) => row.jobId === params.get('jobId'))
      ) ??
      null
    )
  }, [jobs, params])
  const selectedStage = params.get('stage') ?? 'all'
  const selectedCoreTab = coreTab(selectedStage, params.get('core'))
  const availableStages = selectedGroup ? stages(selectedGroup) : []
  const { data, busy, status, run } = useSkillGroups(version)
  // 보기 체크박스는 앱을 다시 켜거나 다른 화면에 다녀와도 유지한다.
  const [filters, setFilters] = useState(readListFilters)
  const { showHidden, hideInvisible, onlyEmpty } = filters
  // 보기 체크박스를 바꿀 때는 고른 스킬을 그대로 둔다(그 스킬이 목록에서 빠지면 첫 행).
  const keepSelection = useRef(false)
  const setFilter = (key: keyof ListFilters, value: boolean) => {
    keepSelection.current = true
    setFilters((current) => {
      const next = { ...current, [key]: value }
      localStorage.setItem(LIST_FILTERS_KEY, JSON.stringify(next))
      return next
    })
  }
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
  // 목록의 숨김 = 개별 제외(인게임에서 안 보이는 스킬) + 0차 규칙(자기 링크·주스탯 엘리멘탈 하모니만 보임)
  //   + 더미(같은 이름 묶음에서 설명이 빈 행, invisible과 상관없음. 사용자 규칙 2026-12-24).
  // 묶음 숨김(계산 무관)은 목록에서 쓰지 않는다(사용자 결정 2026-12-20).
  const excluded = useMemo(() => new Set(data?.hidden.map((s) => s.skillId)), [data])
  const state = useMemo(
    () => ({
      ...saved,
      hidden: new Set([...zeroStageHidden(excluded, skills, zero), ...(bondData.dummies ?? [])])
    }),
    [saved, excluded, skills, zero, bondData]
  )
  // 공용 스킬(0차 정령의 축복 · 여제의 축복, 5차 공용 코어의 에르다 노바 등)은 공용 스킬 페이지로 가는 링크로 보인다.
  const sharedLinks = useMemo(
    () =>
      new Map(
        [...skills, ...coreSkills].flatMap((s) => {
          const path = sharedSkillPath(s)
          return path ? [[s.skillId, path] as const] : []
        })
      ),
    [skills, coreSkills]
  )
  const jobCores = useMemo(() => {
    if (!selectedGroup || !selectedCoreTab) return null
    return coreTabRows(
      selectedStage,
      selectedCoreTab,
      skills,
      coreSkills,
      bondData.fifthCores.filter((c) => c.job === selectedGroup.classKey),
      bondData.jobCores[selectedGroup.classKey ?? ''],
      new Set(
        selectedGroup.advancements.filter(({ stage }) => String(stage) === '6').map((a) => a.jobId)
      )
    )
  }, [bondData, coreSkills, skills, selectedGroup, selectedStage, selectedCoreTab])
  // 하이퍼 대신 초월자 스킬(제로): 하이퍼 탭 이름이 「초월자」, 0차 jobID에 있어도 숨기지 않는다.
  const transcendent = transcendentOf(selectedGroup)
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
    // 5차·6차는 하위 탭(core-tabs)의 행.
    const all = jobCores ? jobCores.rows : skills
    if (jobCores) for (const s of all) matchingJobIds.add(s.jobId)
    const named = zero
      ? all.map((skill) => {
          const name = zero.jobIds.has(skill.jobId) && zero.names.get(skill.skillId)
          return name ? { ...skill, skillName: name } : skill
        })
      : all
    return named.filter(
      (skill) =>
        matchingJobIds.has(skill.jobId) &&
        (selectedStage === 'all' ||
          // 하이퍼: 원본 hyper 2(액티브 3개) · 1(패시브 9개). 다른 차수 탭에는 하이퍼 스킬을 넣지 않는다.
          (selectedStage === 'hyper'
            ? transcendent
              ? transcendent.includes(skill.skillName.trim())
              : skill.hyper === 1 || skill.hyper === 2
            : !skill.hyper)) &&
        (!query ||
          skill.skillId.includes(query) ||
          skill.skillName.toLocaleLowerCase().includes(query))
    )
  }, [selectedGroup, selectedStage, skillSearch, skills, jobCores, zero, transcendent])
  // 이 직업의 6차 부속(조건부로 인게임에 보이는 invisible 스킬)
  const jobParts = useMemo(
    // job이 빈 부속은 5차 공용 jobID의 같은 이름 변형(모든 직업, 부모가 목록에 있을 때만 쓰인다)
    () => bondData.sixthParts.filter((p) => !p.job || p.job === selectedGroup?.classKey),
    [bondData, selectedGroup]
  )
  // 0차 고정 스킬(늘 가진 초보자 스킬·공용 스킬 링크)과 6차 보이는 부속은 invisible이어도 늘 보인다.
  const pinned = useMemo(
    () =>
      new Set([
        ...partPinned(jobParts),
        // 마스터리 문서의 구성은 invisible이어도 인게임에 보인다(제논 퍼지롭 매스커레이드 VI : 폭격).
        ...bondData.bonds
          // 스킬 코어 묶음 구성(일리움 소울 오브 크리스탈:에센스)도 같다.
          .filter(
            (b) =>
              b.job === selectedGroup?.classKey &&
              (b.core?.startsWith('마스터리 · ') || b.core?.startsWith('스킬 코어 · '))
          )
          .flatMap((b) => b.members.map((m) => m.skillId)),
        ...(selectedStage === 'hyper' && transcendent
          ? matches
              .filter((s) => !s.invisible && transcendent.includes(s.skillName.trim()))
              .map((s) => s.skillId)
          : []),
        ...matches
          .filter(
            (s) =>
              zero?.jobIds.has(s.jobId) &&
              (zero.visible.has(s.skillId) ||
                ZERO_ALWAYS.has(s.skillName.trim()) ||
                (zero.own.has(s.skillName.trim()) && !s.invisible) ||
                s.skillName.trim() in ZERO_SHARED)
          )
          .map((s) => s.skillId)
      ]),
    [matches, zero, jobParts, selectedStage, transcendent, bondData.bonds, selectedGroup?.classKey]
  )
  const { filteredSkills, hiddenCount, invisibleCount } = useMemo(
    () =>
      filterSkills(data ? matches : [], state.hidden, showHidden, hideInvisible, onlyEmpty, pinned),
    [data, matches, state, showHidden, hideInvisible, onlyEmpty, pinned]
  )
  // 고정 스킬은 0차 규칙의 「숨김」 표시를 떼고 보인다.
  const tableState = useMemo(
    () => ({ ...state, hidden: new Set([...state.hidden].filter((id) => !pinned.has(id))) }),
    [state, pinned]
  )
  // 결합(6차, 이 직업의 5차 강화 코어)과 6차 부속(주황 띠): 대표 아래 구성이 연달아 오게 놓는다(쪽 나누기 전).
  const jobBonds = useMemo(
    () =>
      withLinks(
        withParts(
          bondData.bonds.filter((b) => b.tier === 'sixth' || b.job === selectedGroup?.classKey),
          jobParts
        ),
        // 레벨 공유 · 전환 트리거는 짝 바로 아래 나열(접지 않음)
        (bondData.links ?? []).filter((l) => l.job === selectedGroup?.classKey)
      ),
    [bondData, selectedGroup, jobParts]
  )
  const bonded = useMemo(() => {
    // 초월자 탭은 사용자 목록 순서(래피드 타임 → 인탠시브 타임)
    // 하이퍼 탭은 액티브(hyper 2) → 패시브(hyper 1) 순(표에 구분 행)
    const rows =
      selectedStage === 'hyper' && transcendent
        ? [...filteredSkills].sort(
            (a, b) =>
              transcendent.indexOf(a.skillName.trim()) - transcendent.indexOf(b.skillName.trim())
          )
        : selectedStage === 'hyper'
          ? [...filteredSkills].sort((a, b) => (b.hyper ?? 0) - (a.hyper ?? 0))
          : filteredSkills
    return orderByBonds(rows, (s) => s.skillId, jobBonds, {
      nameOf: (s) => s.skillName,
      // 더미(invisible False여도 설명이 빈 같은 이름 행)도 같은 이름 스킬 아래 사본(└)으로 모은다.
      invisibleOf: (s) => !!s.invisible || dummySet.has(s.skillId)
    })
  }, [filteredSkills, jobBonds, selectedStage, transcendent, dummySet])
  const [hyperPicks, toggleHyperPick, replaceHyperPicks] = useHyperPicks(selectedGroup?.classKey)
  const [rankerSummary, setRankerSummary] = useState<HyperSummary | null>(null)
  const hyperCounts = useMemo(
    () =>
      rankerSummary
        ? Object.fromEntries(
            Object.entries(rankerSummary.counts).map(([name, n]) => [nameKey(name), n])
          )
        : undefined,
    [rankerSummary]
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
  // 6차 마스터리 코어 · 5차 강화 코어(구성 2개 이상)는 코어 한 행으로 접고, 펼치면 아래에 구성 행(검색 중엔 모두 펼침)
  const [openCores, setOpenCores] = useState<Set<string>>(() => new Set(listMemory.openCores))
  // 주황 부속은 부모 행을 누르면 펼친다(부모 skillID).
  const [openParts, setOpenParts] = useState<Set<string>>(() => new Set(listMemory.openParts))
  useEffect(() => {
    listMemory.openCores = openCores
    listMemory.openParts = openParts
  }, [openCores, openParts])
  const flip = (set: Set<string>, key: string) => {
    const next = new Set(set)
    if (!next.delete(key)) next.add(key)
    return next
  }
  const toggleCore = (key: string) => setOpenCores((current) => flip(current, key))
  const collapseAll = () => {
    setOpenCores(new Set())
    setOpenParts(new Set())
  }
  // 부속 skillID → 부모 skillID(보이는 부속만, 이름이 같은 사본은 부속이 아니다)
  const partParent = useMemo(() => {
    const map = new Map<string, string>()
    for (const [id, mark] of bonded.marks)
      if (mark.part && !mark.copyOf) {
        const members = mark.bond.members
        const at = members.findIndex((m) => m.skillId === id)
        const parent = members
          .slice(0, at)
          .reverse()
          .find((m) => !m.part)
        if (parent) map.set(id, parent.skillId)
      }
    return map
  }, [bonded])
  const partCount = useMemo(() => {
    const count = new Map<string, number>()
    for (const parent of partParent.values()) count.set(parent, (count.get(parent) ?? 0) + 1)
    return count
  }, [partParent])
  const searching = !!skillSearch.trim()
  // 부속이 있는 행: 「부속 n」 단추로 부속을 펼치고 닫는다.
  const partToggles = useMemo(
    () =>
      new Map(
        [...partCount].map(([id, count]) => [id, { count, open: searching || openParts.has(id) }])
      ),
    [partCount, openParts, searching]
  )
  const togglePart = (id: string) => setOpenParts((current) => flip(current, id))
  const items = useMemo(() => {
    const parentOf = (id: string) =>
      partParent.get(id) ?? partParent.get(bonded.marks.get(id)?.copyOf ?? '')
    const folded = bonded.rows.filter((s) => {
      const parent = parentOf(s.skillId)
      return !parent || searching || openParts.has(parent)
    })
    return coreItems(folded, (s) => s.skillId, bonded.marks, openCores, searching)
  }, [bonded, openCores, openParts, partParent, searching])
  const rowById = useMemo(() => new Map(bonded.rows.map((s) => [s.skillId, s])), [bonded])
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize))
  const pageItems = useMemo(
    () => items.slice((page - 1) * pageSize, page * pageSize),
    [items, page]
  )
  // 이미지: 페이지의 스킬 행과 코어 구성(합성 아이콘·코어 상세)
  const visibleSkills = useMemo(
    () => [
      ...new Set(
        pageItems.flatMap((item) =>
          item.type === 'skill'
            ? [item.skill]
            : // 접힌 부속도 합성 아이콘(iconIds)에 들어갈 수 있다.
              [...item.core.memberIds, ...item.core.iconIds]
                .map((id) => rowById.get(id))
                .filter((s) => !!s)
        )
      )
    ],
    [pageItems, rowById]
  )
  const firstItem = items[0]
  const selectedCore =
    (selectedSkillId.startsWith('core:')
      ? items.find(
          (item) => item.type === 'core' && coreSelection(item.core.key) === selectedSkillId
        )
      : !selectedSkillId && firstItem?.type === 'core'
        ? firstItem
        : undefined) ?? null
  const selectedSkill = selectedCore
    ? null
    : (filteredSkills.find((skill) => skill.skillId === selectedSkillId) ??
      (firstItem?.type === 'skill' ? firstItem.skill : null))
  // 코어 상세에 보일 구성: 부속이 아닌 구성 + 합성 아이콘에 든 스킬(퓨리어스 엣지), 사본 제외.
  // 제논은 저격 · 폭격만 보이고 처형 · 포화(부속)는 펼친 스킬 행에서 본다. 접힌 부속도 결합에서 찾는다.
  const coreMembers = (() => {
    if (selectedCore?.type !== 'core') return []
    const { core } = selectedCore
    const bond = bonded.marks.get(core.memberIds[0])?.bond
    const icons = new Set(core.iconIds)
    const ids = bond
      ? bond.members
          // 관계 스킬(호영 허/실)은 구성이 아니라 짝의 레벨 공유다.
          .filter((m) => (!m.part && !m.link) || icons.has(m.skillId))
          .map((m) => m.skillId)
      : core.memberIds
    return [...new Set([...ids, ...core.iconIds])]
      .filter((id) => !bonded.marks.get(id)?.copyOf)
      .map((id) => rowById.get(id))
      .filter((s) => !!s)
  })()
  // 코어 상세에서 구성 스킬을 고르면 그 코어를 펼치고 그 스킬로 간다.
  const selectCoreMember = (skillId: string) => {
    const owner = items.find(
      (item) => item.type === 'core' && item.core.memberIds.includes(skillId)
    )
    if (owner?.type === 'core') setOpenCores((current) => new Set([...current, owner.core.key]))
    setSelectedSkillId(skillId)
  }
  useEffect(() => {
    const index = items.findIndex((item) =>
      item.type === 'skill'
        ? item.skill.skillId === selectedSkillId
        : coreSelection(item.core.key) === selectedSkillId
    )
    // 페이지는 고른 항목을 따라가기만 한다(같은 페이지면 setPage가 다시 그리지 않는다).
    if (index >= 0) setPage(Math.floor(index / pageSize) + 1)
  }, [items, selectedSkillId])

  useEffect(() => {
    let active = true
    setJobs(jobDataCache.get(version) ?? null)
    setJobError('')
    if (!version) return
    // 버전별로 저장된 직업 목록(로컬 캐시)을 바로 쓴다. 없을 때만 main이 DB에서 읽어 저장한다.
    void window.api.listSkillJobs(version).then(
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
    let active = true
    const cacheKey = skillCacheKey(version, CORE_JOB_IDS)
    setCoreSkills(skillDataCache.get(cacheKey) ?? [])
    if (!version) return
    void window.api.listSkillData({ version, jobIds: CORE_JOB_IDS }).then(
      (result) => {
        skillDataCache.set(cacheKey, result)
        if (active) setCoreSkills(result)
      },
      () => undefined
    )
    return () => {
      active = false
    }
  }, [version])

  useEffect(() => {
    if (keepSelection.current) return
    setChecked([])
    setPage(1)
    // 다른 화면에서 돌아왔으면 고른 스킬을 되살린다(목록 매개변수를 되살린 뒤 한 번).
    if (restoredParams.current) {
      if (!params.toString()) return
      if (params.toString() === restoredParams.current) {
        setSelectedSkillId(listMemory.skillId)
        return
      }
      restoredParams.current = ''
    }
    setSelectedSkillId(params.get('skillId') ?? '')
  }, [params, selectedGroup, selectedStage, skillSearch, filters, data])
  // 보기 체크박스를 바꾼 뒤: 고른 스킬이 남아 있으면 그 쪽으로 넘긴다.
  useEffect(() => {
    if (!keepSelection.current) return
    keepSelection.current = false
    const index = items.findIndex((item) =>
      item.type === 'skill'
        ? item.skill.skillId === selectedSkill?.skillId
        : item.core.key === (selectedCore?.type === 'core' ? selectedCore.core.key : '')
    )
    setPage(index < 0 ? 1 : Math.floor(index / pageSize) + 1)
  }, [items, selectedSkill, selectedCore])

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

  const selectGroup = (group: JobGroup, stage = 'all', core?: string | null): void => {
    if (params.has('skillId')) setSkillSearch('')
    const next = new URLSearchParams()
    next.set('jobId', group.representativeJobId)
    if (stage !== 'all') next.set('stage', stage)
    if (core) next.set('core', core)
    setParams(next)
  }
  // 다른 직업을 고르면 보고 있던 차수·코어 하위 탭을 그대로 둔다(그 직업에 없는 차수면 첫 차수).
  const switchGroup = (group: JobGroup): void => {
    const available = stages(group)
    const keep = available.includes(selectedStage)
    selectGroup(group, keep ? selectedStage : available[0], keep ? selectedCoreTab : null)
  }

  const split = usePanelSplit('single', {
    storageKey: 'maple-insight-skill-list-panel-width',
    defaultWidth: 310,
    leading: JOB_LIST_WIDTH
  })
  return (
    // 화면 높이에 고정하고 목록과 상세 패널이 각자 스크롤한다(페이지 전체가 스크롤되지 않게).
    <div
      ref={split.gridRef}
      className="grid h-[calc(100vh-65px)] grid-rows-[minmax(0,1fr)] border-t border-app-border"
      style={{
        gridTemplateColumns:
          JOB_LIST_WIDTH + 'px ' + panelColumns(split.width, 'single', JOB_LIST_WIDTH)
      }}
    >
      <SkillJobSidebar
        jobError={jobError}
        jobs={jobs}
        onSelectGroup={switchGroup}
        selectedGroup={selectedGroup}
      />

      <section
        aria-label="스킬 목록"
        className="relative min-h-0 min-w-0 overflow-y-auto p-4 [scrollbar-gutter:stable] max-[1199px]:border-r-0"
      >
        {!selectedGroup ? (
          <p className="py-24 text-center text-small text-app-muted">
            {jobs ? '왼쪽에서 직업을 선택하세요.' : jobError || '직업을 불러오는 중입니다.'}
          </p>
        ) : (
          <>
            {/* 위 줄: 차수 필터 | 버전 경고 아이콘 · 이미지 추출. 직업 이름·버전은 사이드바와 상단 바에 있어 따로 두지 않는다. */}
            <div className="flex items-end gap-2 border-b border-app-border">
              {/* 차수 탭(직각). 「전체」는 숨겨 두었다(URL stage 없이 들어오면 전체가 보인다).
                  탭이 많아도(듀얼블레이드 1.5차 · 2.5차) 한 줄을 지키고, 모자라면 탭만 가로로 스크롤한다(휠로도 넘긴다). */}
              <div
                className="scrollbar-hidden -mb-px min-w-56 flex-1 overflow-x-auto overflow-y-hidden pb-px"
                onWheel={(event) => {
                  if (event.deltaY) event.currentTarget.scrollLeft += event.deltaY
                }}
              >
                <PageTabs
                  active={selectedStage}
                  className="w-max flex-nowrap"
                  name="차수 필터"
                  size="sm"
                  tabs={availableStages.map((stage) => ({
                    id: stage,
                    label: stageLabel(stage, selectedGroup)
                  }))}
                  onSelect={(stage) => selectedGroup && selectGroup(selectedGroup, stage)}
                />
              </div>
              <div className="mb-1.5 flex min-w-0 flex-wrap items-center justify-end gap-2 [&_button]:h-8 [&_button]:py-0">
                {/* 같은 직업의 스킬 수치로(마지막 패시브/공격 탭) */}
                <button
                  className="action-secondary inline-flex items-center gap-2"
                  disabled={!selectedGroup}
                  type="button"
                  onClick={() => {
                    if (!selectedGroup) return
                    statsMemory.classKey = selectedGroup.classKey
                    void navigate(
                      viewPaths['skill-stats'] + (statsMemory.attack ? '?tab=attack' : '')
                    )
                  }}
                >
                  <Calculator aria-hidden="true" size={14} />
                  스킬 수치
                </button>
                <ClientVersionStatus
                  clientVersion={clientVersion}
                  mismatch={clientVersionMismatch}
                />
                {/* 이미지 추출은 자주 쓰지 않아 아이콘만 둔다(이름은 마우스를 올리면 보인다). 차수 탭 자리를 넓힌다. */}
                <button
                  aria-label={extractingAll ? '전체 추출 중…' : '전체 이미지 추출'}
                  className="action-secondary inline-flex w-9 items-center justify-center px-0"
                  disabled={!version || isExtracting}
                  title={extractingAll ? '전체 추출 중…' : '전체 이미지 추출'}
                  type="button"
                  onClick={() => void extractAll()}
                >
                  <Layers aria-hidden="true" size={15} />
                </button>
                <button
                  aria-label={extractingJobId ? '이미지 추출 중…' : '선택 직업 이미지 추출'}
                  className="action-secondary inline-flex w-9 items-center justify-center px-0"
                  disabled={!selectedGroup || isExtracting}
                  title={extractingJobId ? '이미지 추출 중…' : '선택 직업 이미지 추출'}
                  type="button"
                  onClick={() => void extractSelectedGroup()}
                >
                  <Download aria-hidden="true" size={15} />
                </button>
              </div>
            </div>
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
            {status}
            {/* 가운데 줄: 개수와 보기 필터 */}
            <div className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2 border-b border-app-border py-3 text-small text-app-muted">
              <strong className="text-body text-app-text">
                스킬 목록{' '}
                <span className="inline-block min-w-[4.5em] text-app-muted tabular-nums">
                  총 {filteredSkills.length}개
                </span>
              </strong>
              {data && (
                <>
                  <span>숨김 {hiddenCount}개</span>
                  <span>invisible {invisibleCount}개</span>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={showHidden}
                      onChange={(e) => setFilter('showHidden', e.target.checked)}
                    />
                    숨김 항목 보기
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={hideInvisible}
                      onChange={(e) => setFilter('hideInvisible', e.target.checked)}
                    />
                    invisible 숨기기
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={onlyEmpty}
                      onChange={(e) => setFilter('onlyEmpty', e.target.checked)}
                    />
                    설명 없음만
                  </label>
                </>
              )}
            </div>
            {/* 아래 줄: 선택 동작 · 검색. 스킬을 골라도 표가 밀리지 않는다. */}
            <div className="flex flex-wrap items-center justify-end gap-2 py-3 text-small text-app-muted">
              {selectedCoreTab && (
                <div
                  aria-label="코어 구분"
                  className="mr-auto flex border border-app-border-strong"
                  role="tablist"
                >
                  {CORE_TABS[selectedStage].map(([id, label]) => (
                    <button
                      aria-selected={selectedCoreTab === id}
                      className={`h-9 border-0 border-r border-app-border-strong px-4 last:border-r-0 ${selectedCoreTab === id ? 'bg-app-border font-bold text-app-text' : 'bg-transparent text-app-muted hover:bg-app-surface-hover hover:text-app-text'}`}
                      key={id}
                      role="tab"
                      type="button"
                      onClick={() => {
                        const next = new URLSearchParams(params)
                        next.set('core', id)
                        next.delete('skillId')
                        setParams(next)
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              {data && (
                <div
                  data-selection-actions
                  className="flex items-center gap-2 [&_button]:h-9 [&_button]:rounded-none [&_button]:px-3 [&_button]:py-0"
                >
                  <button
                    className="action-secondary"
                    disabled={!openCores.size && !openParts.size}
                    type="button"
                    onClick={collapseAll}
                  >
                    전체 접기
                  </button>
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
              )}
              <label className="relative block w-[280px] min-w-[200px]">
                <span className="sr-only">스킬명 또는 스킬 ID 검색</span>
                <input
                  className="h-9 w-full rounded-none border border-app-border-strong bg-app-input pr-9 pl-3 text-small"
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
            {skillError && (
              <p className="text-small text-app-danger" role="alert">
                {skillError}
              </p>
            )}
            {loadingSkills && (
              <p className="text-small text-app-muted">스킬을 불러오는 중입니다.</p>
            )}
            {data &&
              !loadingSkills &&
              !skillError &&
              selectedStage === 'hyper' &&
              selectedGroup && (
                <HyperRankerBar
                  key={selectedGroup.classKey}
                  group={selectedGroup}
                  allGroups={jobs?.jobGroups ?? []}
                  hypers={visibleSkills.filter((s) => s.hyper === 1)}
                  onSummary={setRankerSummary}
                  onApply={replaceHyperPicks}
                />
              )}
            {data && !loadingSkills && !skillError && (
              <SkillTable
                version={version}
                state={tableState}
                bonds={bonded.marks}
                copies={bonded.copies}
                stageLabels={jobCores?.labels}
                stageTitles={jobCores?.titles}
                sharedLinks={sharedLinks}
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
                partToggles={partToggles}
                onTogglePart={togglePart}
                selectedGroup={selectedGroup}
                selectedSkillId={
                  selectedCore?.type === 'core'
                    ? coreSelection(selectedCore.core.key)
                    : selectedSkill?.skillId
                }
                selectedStage={selectedStage}
                skills={visibleSkills}
                items={pageItems}
                onToggleCore={toggleCore}
                hyperPicks={hyperPicks}
                onHyperPick={toggleHyperPick}
                hyperCounts={hyperCounts}
                hyperTotal={rankerSummary?.total}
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
          </>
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
        override={
          selectedCore?.type === 'core' && (
            <CoreDetailPanel
              core={selectedCore.core}
              images={images}
              members={coreMembers}
              version={version}
              onSelectSkill={selectCoreMember}
            />
          )
        }
        skill={selectedSkill}
        split={split}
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

/** 이미지 추출 버튼 옆 아이콘. 선택 버전과 설치 클라이언트가 다르거나 확인하지 못했을 때만 보인다(문구는 툴팁). */
function ClientVersionStatus({
  clientVersion,
  mismatch
}: {
  clientVersion: InstalledClientVersion | null
  mismatch: boolean
}): React.JSX.Element | null {
  if (!clientVersion || (clientVersion.status === 'detected' && !mismatch)) return null
  const message =
    clientVersion.status === 'unknown'
      ? `설치된 클라이언트 버전을 확인하지 못했습니다: ${clientVersion.reason}`
      : `설치된 클라이언트는 ${clientVersionLabel(clientVersion)}입니다(패처 기록 ${new Date(clientVersion.loggedAt).toLocaleString('ko-KR')}). ` +
        '이미지 추출은 설치된 클라이언트를 읽으므로, 선택한 버전과 다르면 다른 버전 이미지가 이 버전 폴더에 섞입니다.'
  return (
    <span
      aria-label={message}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-app ${mismatch ? 'bg-app-warning-bg text-app-warning' : 'text-app-muted'}`}
      role={mismatch ? 'alert' : 'status'}
      title={message}
    >
      <AlertTriangle aria-hidden="true" size={15} />
    </span>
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
      className="mt-3 rounded-app border border-app-info-border bg-app-info-bg p-4"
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
        className="mt-3 h-2 overflow-hidden rounded-app bg-app-border"
        role="progressbar"
      >
        <div
          className={`h-full rounded-app bg-app-info transition-[width] ${loading ? 'w-1/4 animate-pulse' : ''}`}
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
