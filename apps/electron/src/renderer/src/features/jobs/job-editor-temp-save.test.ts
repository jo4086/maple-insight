import { afterEach, expect, it, vi } from 'vitest'

import type { JobDraft } from '../../../../shared/job-data'

import { scheduleJobEditorTempSave } from './job-editor-temp-save'
import { jobDraftChanged, jobDraftForSave, rebaseJobDraft } from './job-model'

const baseline: JobDraft = {
  jobId: '112',
  jobName: '히어로',
  classKey: 'hero',
  displayName: '히어로',
  englishName: 'Hero',
  affiliation: '모험가',
  classGroup: ['전사'],
  mainStat: 'STR',
  subStat: '',
  primaryWeapons: [],
  secondaryWeapons: [],
  newWeaponTypes: [],
  revision: 1
}
const input = { jobId: '112', classKey: 'hero', version: '1.2.3', baseline, draft: baseline }

afterEach(() => vi.useRealTimers())

it('debounces writes and only sends the latest unvalidated input to temporary storage', async () => {
  vi.useFakeTimers()
  const api = {
    writeJobEditorDraft: vi.fn().mockResolvedValue(undefined),
    savePendingJobEdit: vi.fn()
  }
  const onSaved = vi.fn()
  const onError = vi.fn()
  const cancel = scheduleJobEditorTempSave(api, input, vi.fn(), onSaved, onError)
  await vi.advanceTimersByTimeAsync(699)
  expect(api.writeJobEditorDraft).not.toHaveBeenCalled()
  cancel()

  const incomplete = {
    ...input,
    draft: { ...baseline, englishName: '', mainStat: '', classKey: 'Invalid key', displayName: '' }
  }
  scheduleJobEditorTempSave(api, incomplete, vi.fn(), onSaved, onError)
  await vi.advanceTimersByTimeAsync(699)
  expect(api.writeJobEditorDraft).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  expect(api.writeJobEditorDraft).toHaveBeenCalledExactlyOnceWith(incomplete)
  expect(onSaved).toHaveBeenCalledTimes(1)
  expect(onError).not.toHaveBeenCalled()
  expect(api.savePendingJobEdit).not.toHaveBeenCalled()
})

it('detects, saves and rebases changes to the class key and Korean name', () => {
  const edit = { ...baseline, classKey: 'new-hero', displayName: '새 이름' }
  expect(jobDraftChanged(baseline, { ...baseline, classKey: edit.classKey })).toBe(true)
  expect(jobDraftChanged(baseline, { ...baseline, displayName: edit.displayName })).toBe(true)
  expect(jobDraftForSave(edit)).toMatchObject({ classKey: 'new-hero', displayName: '새 이름' })
  expect(
    rebaseJobDraft(baseline, edit, { ...baseline, englishName: 'Newest', revision: 3 })
  ).toMatchObject({
    classKey: 'new-hero',
    displayName: '새 이름',
    englishName: 'Newest',
    revision: 3
  })
})
