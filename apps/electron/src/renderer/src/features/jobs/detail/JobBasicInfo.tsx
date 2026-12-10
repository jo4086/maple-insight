import { ChevronDown } from 'lucide-react'
import type { Dispatch, SetStateAction } from 'react'

import type { JobDraft, JobSummary, WeaponTypeOption } from '../../../../../shared/job-data'
import { classGroups, weaponOptionLabel } from '../job-model'
import { JobStatPicker } from '../JobStatPicker'
import { JobTaxonomySelect, type JobTaxonomyCatalog } from '../list/JobTaxonomySelect'

const inlineFields: { key: keyof JobDraft; label: string }[] = [
  { key: 'englishName', label: '영문 이름' },
  { key: 'classGroup', label: '직업군' },
  { key: 'affiliation', label: '소속' },
  { key: 'race', label: '종족' },
  { key: 'mainStat', label: '주스탯' },
  { key: 'subStat', label: '부스탯' }
]

function weaponLabels(keys: string[], options: WeaponTypeOption[]): string {
  if (!keys.length) return '미입력'
  return keys
    .map((key) =>
      weaponOptionLabel(
        options.find((option) => option.key === key) ?? {
          key,
          category: 'weapon',
          part: key,
          classGroupKeys: [],
          handType: null,
          weaponConstant: null
        }
      )
    )
    .join(', ')
}

type Props = {
  selectedJob: JobSummary
  taxonomy: JobTaxonomyCatalog
  raceLabel: string
  fallbackRaceLabel: string
  isClass: boolean
  currentDraft: JobDraft
  weaponTypes: WeaponTypeOption[]
  editing: JobDraft | null
  saving: boolean
  editorAvailable: boolean
  setEditing: Dispatch<SetStateAction<JobDraft | null>>
  beginInlineEdit: () => void
}

export function JobBasicInfo({
  selectedJob,
  taxonomy,
  raceLabel,
  fallbackRaceLabel,
  isClass,
  currentDraft,
  weaponTypes,
  editing,
  saving,
  editorAvailable,
  setEditing,
  beginInlineEdit
}: Props): React.JSX.Element {
  return (
    <>
      <dl className="m-0 divide-y divide-app-border text-body">
        <div className="grid min-h-11 grid-cols-[105px_minmax(0,1fr)] items-center py-1">
          <dt className="text-app-muted">jobID</dt>
          <dd className="m-0 font-mono">{selectedJob.jobId}</dd>
        </div>
        <div className="grid min-h-11 grid-cols-[105px_minmax(0,1fr)] items-center py-1">
          <dt className="text-app-muted">{isClass ? '원본 직업 이름' : '직업 이름'}</dt>
          <dd className="m-0">{currentDraft.jobName}</dd>
        </div>
        {inlineFields.map(({ key, label }) => {
          const statField = key === 'mainStat' || key === 'subStat'
          return (
            <div
              className={`grid min-h-11 grid-cols-[105px_minmax(0,1fr)] items-center ${statField ? 'py-1' : ''}`}
              key={key}
            >
              <dt className="text-app-muted">{key === 'subStat' ? '부스탯 (선택)' : label}</dt>
              <dd className="m-0 min-w-0">
                {statField ? (
                  <JobStatPicker
                    disabled={!editing || saving}
                    label={label}
                    value={String(currentDraft[key])}
                    onChange={(value) =>
                      setEditing((current) => (current ? { ...current, [key]: value } : current))
                    }
                  />
                ) : editing ? (
                  key === 'race' || key === 'affiliation' ? (
                    <JobTaxonomySelect
                      field={key}
                      taxonomy={taxonomy}
                      value={editing[key] ?? ''}
                      placeholder={key === 'race' ? fallbackRaceLabel : '선택'}
                      className="w-full max-w-[220px]"
                      disabled={saving}
                      onChange={(value) =>
                        setEditing((current) => (current ? { ...current, [key]: value } : current))
                      }
                    />
                  ) : key === 'classGroup' ? (
                    <div className="relative w-full max-w-[180px]">
                      <select
                        aria-label={label}
                        className="h-8 w-full appearance-none rounded-md border border-app-border-strong bg-app-input pr-9 pl-3 text-body"
                        disabled={saving}
                        value={String(editing[key])}
                        onChange={(event) => setEditing({ ...editing, [key]: event.target.value })}
                      >
                        <option value="">선택</option>
                        {classGroups.map((option) => (
                          <option key={option}>{option}</option>
                        ))}
                      </select>
                      <ChevronDown
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-app-muted"
                        size={16}
                        strokeWidth={1.75}
                      />
                    </div>
                  ) : (
                    <input
                      aria-label={label}
                      className="h-8 w-full max-w-[300px] rounded-md border border-app-border-strong bg-app-input px-3 text-body"
                      disabled={saving}
                      value={String(editing[key])}
                      onChange={(event) => setEditing({ ...editing, [key]: event.target.value })}
                    />
                  )
                ) : (
                  <span>{key === 'race' ? raceLabel : String(currentDraft[key]) || '미입력'}</span>
                )}
              </dd>
            </div>
          )
        })}
        <div className="grid min-h-11 grid-cols-[105px_minmax(0,1fr)] items-center py-1">
          <dt className="text-app-muted">주무기</dt>
          <dd className="m-0 min-w-0 break-words">
            {weaponLabels(currentDraft.primaryWeapons, weaponTypes)}
          </dd>
        </div>
        <div className="grid min-h-11 grid-cols-[105px_minmax(0,1fr)] items-center py-1">
          <dt className="text-app-muted">보조무기</dt>
          <dd className="m-0 min-w-0 break-words">
            {weaponLabels(currentDraft.secondaryWeapons, weaponTypes)}
          </dd>
        </div>
      </dl>
      {editing && (
        <p className="mt-4 rounded-md border border-app-warning-border bg-app-warning-bg p-3 text-small text-app-warning">
          DB 원본 직업명, 새 무기 후보, 전직 연결은 이 metadata 편집에서 제외됩니다.
        </p>
      )}
      {!editing && (
        <button
          className="action-secondary mt-5"
          disabled={!editorAvailable}
          type="button"
          onClick={beginInlineEdit}
        >
          기본 정보 수정
        </button>
      )}
    </>
  )
}
