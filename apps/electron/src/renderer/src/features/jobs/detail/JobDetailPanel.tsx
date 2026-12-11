import { ChevronRight, Pencil, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'

import type { JobGroup, JobSummary, WeaponTypeOption } from '../../../../../shared/job-data'
import { effectiveRaceLabel } from '../job-race-model'
import type { JobTaxonomyCatalog } from '../list/JobTaxonomySelect'

import { JobBasicInfo } from './JobBasicInfo'
import type { useInlineJobEdit } from './use-inline-job-edit'

const detailTabs = ['기본 정보', '전직 정보', '스킬 정보', '링크 스킬', '기타 데이터'] as const
type DetailTab = (typeof detailTabs)[number]

type Props = {
  selectedJob: JobSummary
  taxonomy: JobTaxonomyCatalog
  selectedGroup: JobGroup | null
  weaponTypes: WeaponTypeOption[]
  editorAvailable: boolean
  canOpenEditor: boolean
  onClose: () => void
  onOpenEditor: () => void
  edit: ReturnType<typeof useInlineJobEdit>
}

export function JobDetailPanel({
  selectedJob,
  taxonomy,
  selectedGroup,
  weaponTypes,
  editorAvailable,
  canOpenEditor,
  onClose,
  onOpenEditor,
  edit
}: Props): React.JSX.Element | null {
  const [activeTab, setActiveTab] = useState<DetailTab>('기본 정보')
  const scrollArea = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (scrollArea.current) scrollArea.current.scrollTop = 0
  }, [selectedJob.jobId])
  const {
    editing,
    currentDraft,
    saving,
    staleConflict,
    error,
    hasInlineChanges,
    setEditing,
    beginInlineEdit,
    confirmInlineNavigation,
    clearEdit,
    saveInline,
    reloadInlineLatest,
    retryInlineLatest
  } = edit
  if (!currentDraft) return null

  return (
    <aside
      aria-label="직업 상세"
      className="sticky top-[65px] flex h-[calc(100dvh-65px)] min-w-0 flex-col self-start border-l border-app-border bg-app-surface max-[1100px]:fixed max-[1100px]:top-auto max-[1100px]:right-0 max-[1100px]:bottom-0 max-[1100px]:z-20 max-[1100px]:h-auto max-[1100px]:max-h-[75dvh] max-[1100px]:w-[min(420px,100vw)] max-[1100px]:border-t max-[1100px]:shadow-2xl"
    >
      <div className="flex items-start justify-between gap-1 px-4 pt-4">
        <header className="mb-3 min-w-0 flex items-center gap-3">
          <div>
            <h1 className="my-1 break-words text-page-title font-bold tracking-page-title">
              {selectedJob.jobName}
            </h1>
          </div>
          <button
            aria-label={`${selectedJob.jobName} 전체 편집`}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-md border-0 bg-transparent text-app-muted hover:bg-app-surface-hover hover:text-app-accent disabled:cursor-not-allowed disabled:opacity-40"
            disabled={!canOpenEditor}
            title={canOpenEditor ? '전체 편집' : '편집 작업본을 사용할 수 없습니다'}
            type="button"
            onClick={onOpenEditor}
          >
            <Pencil aria-hidden="true" size={16} strokeWidth={1.75} />
          </button>
        </header>
        <button
          aria-label="상세 닫기"
          className="grid size-8 shrink-0 place-items-center rounded text-app-muted hover:bg-app-surface-hover hover:text-app-accent"
          title="상세 닫기"
          type="button"
          onClick={onClose}
        >
          <X aria-hidden="true" size={16} strokeWidth={1.75} />
        </button>
      </div>
      <nav
        aria-label="직업 상세 탭"
        className="mx-4 flex shrink-0 gap-2 overflow-x-auto border-b border-app-border text-small font-semibold text-app-muted"
        role="tablist"
      >
        {detailTabs.map((tab) => (
          <button
            aria-selected={activeTab === tab}
            className={`shrink-0 border-x-0 border-t-0 bg-transparent px-2 py-2 font-inherit ${activeTab === tab ? 'border-b-2 border-app-accent text-app-text' : 'border-b-2 border-transparent text-app-muted'}`}
            key={tab}
            role="tab"
            type="button"
            onClick={() => setActiveTab(tab)}
          >
            {tab}
          </button>
        ))}
      </nav>
      <div className="min-h-0 overflow-auto px-4 pb-5" ref={scrollArea}>
        {error && (
          <div
            className="mb-4 rounded-lg border border-app-danger-border bg-app-danger-bg p-3 text-small text-app-danger"
            role="alert"
          >
            {error}
          </div>
        )}
        {staleConflict && (
          <div
            className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-app-warning-border bg-app-warning-bg p-3 text-small text-app-warning"
            role="status"
          >
            <span>현재 입력을 유지했습니다. 사용자 선택 전에는 자동 재시도하지 않습니다.</span>
            <button
              className="action-secondary"
              disabled={saving}
              type="button"
              onClick={() => void reloadInlineLatest()}
            >
              최신 작업본 불러오기
            </button>
            <button
              className="action-primary"
              disabled={saving}
              type="button"
              onClick={() => void retryInlineLatest()}
            >
              최신 기준으로 재시도
            </button>
          </div>
        )}
        {activeTab === '기본 정보' && (
          <JobBasicInfo
            beginInlineEdit={beginInlineEdit}
            taxonomy={taxonomy}
            raceLabel={effectiveRaceLabel(
              currentDraft.race,
              selectedGroup,
              taxonomy.catalog,
              taxonomy.databaseTaxonomy?.race
            )}
            currentDraft={currentDraft}
            editing={editing}
            editorAvailable={editorAvailable && canOpenEditor}
            isClass={Boolean(selectedGroup)}
            saving={saving}
            selectedJob={
              selectedGroup?.representativeUnavailable
                ? { ...selectedJob, jobId: '—' }
                : selectedJob
            }
            setEditing={setEditing}
            weaponTypes={weaponTypes}
          />
        )}
        {activeTab === '전직 정보' && (
          <section aria-label="전직 정보" className="mt-5">
            {selectedGroup ? (
              <>
                <div className="overflow-hidden rounded-lg border border-app-border">
                  <div className="grid grid-cols-[36px_58px_minmax(0,1fr)] gap-3 border-b border-app-border bg-app-surface-2 px-4 py-3 text-caption font-semibold text-app-muted">
                    <span>차수</span>
                    <span>jobID</span>
                    <span>이름</span>
                  </div>
                  {selectedGroup.advancements.map((advancement) => {
                    const isRepresentativeFourthStage =
                      advancement.stage === 4 &&
                      advancement.jobId === selectedGroup.representativeJobId

                    return (
                      <div
                        className={`grid grid-cols-[36px_58px_minmax(0,1fr)] items-center gap-3 border-b border-app-border px-4 py-3 text-body last:border-b-0 ${isRepresentativeFourthStage ? 'shadow-[inset_2px_0_0_var(--color-app-accent)]' : ''}`}
                        key={`${advancement.stage}-${advancement.jobId}`}
                      >
                        <strong>
                          {advancement.stage}차
                          {isRepresentativeFourthStage && (
                            <span className="sr-only"> 대표 4차 전직</span>
                          )}
                        </strong>
                        <code className="text-app-muted">{advancement.jobId}</code>
                        <span>
                          <span className="mr-2 text-caption text-app-muted">원본 이름</span>
                          {advancement.jobName}
                          {advancement.requiresReview && (
                            <span className="ml-2 rounded-full border border-app-warning-border bg-app-warning-bg px-2 py-1 text-micro font-semibold text-app-warning">
                              검토 필요
                            </span>
                          )}
                        </span>
                      </div>
                    )
                  })}
                </div>
                <p className="mt-3 text-small text-app-muted">5차 전직은 별도 jobID가 없습니다.</p>
              </>
            ) : (
              <p className="text-body text-app-muted">연결된 전직 정보가 없습니다.</p>
            )}
          </section>
        )}
        {activeTab === '스킬 정보' && (
          <section aria-label="차수별 스킬 이동" className="mt-5">
            {selectedGroup ? (
              <div className="grid gap-2">
                {[
                  ...new Set([
                    ...selectedGroup.advancements.map(({ stage }) => String(stage)),
                    '5',
                    '6'
                  ])
                ]
                  .sort((a, b) => Number(a) - Number(b))
                  .map((stage) => (
                    <Link
                      className="flex items-center justify-between rounded-lg border border-app-border bg-app-surface px-4 py-3 text-body text-app-text hover:border-app-accent hover:text-app-accent"
                      key={stage}
                      to={`/skill?jobId=${encodeURIComponent(selectedGroup.representativeJobId)}&stage=${encodeURIComponent(stage)}`}
                      onClick={(event) => {
                        if (!confirmInlineNavigation()) event.preventDefault()
                      }}
                    >
                      <span>{stage}차 스킬 목록</span>
                      <ChevronRight aria-hidden="true" size={16} strokeWidth={1.75} />
                    </Link>
                  ))}
              </div>
            ) : (
              <p className="text-body text-app-muted">연결된 직업 차수가 없습니다.</p>
            )}
          </section>
        )}
        {activeTab !== '기본 정보' && activeTab !== '전직 정보' && activeTab !== '스킬 정보' && (
          <div aria-label={`${activeTab} 빈 화면`} className="min-h-40" />
        )}
      </div>
      {editing && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-app-warning-border bg-app-warning-bg px-4 py-3">
          <span className="text-small font-semibold text-app-warning">
            저장하지 않은 변경사항이 있습니다.
          </span>
          <div className="flex gap-2">
            <button
              className="action-secondary"
              disabled={saving}
              type="button"
              onClick={clearEdit}
            >
              편집 취소
            </button>
            <button
              className="action-primary"
              disabled={saving || !hasInlineChanges || staleConflict || !editorAvailable}
              type="button"
              onClick={() => void saveInline()}
            >
              {saving ? '저장 중...' : '작업본에 적용'}
            </button>
          </div>
        </div>
      )}
    </aside>
  )
}
