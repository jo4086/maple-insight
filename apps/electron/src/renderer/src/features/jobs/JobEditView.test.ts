// @vitest-environment jsdom

import * as React from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type { JobDataSnapshot, JobDraft } from '../../../../shared/job-data'
import type { JobEditorDraft, JobEditorDraftInput } from '../../../../shared/job-editor-drafts'
import type { PushNotification } from '../notifications/useNotifications'
import type { VersionContextValue } from '../version/model'

import { JobEditView } from './JobEditView'
import { useJobEditorDraftNotice } from './use-job-editor-draft-notice'

vi.mock('../../app/WorkspaceContext', () => ({
  useWorkspace: () => ({ setNavigationGuard: vi.fn() })
}))

const { act, createElement } = React
const baseline: JobDraft = {
  jobId: '112',
  jobName: '히어로',
  englishName: 'Hero',
  classGroup: ['전사'],
  affiliation: 'adventurer',
  race: 'human',
  mainStat: 'STR',
  subStat: 'DEX',
  primaryWeapons: [],
  secondaryWeapons: [],
  newWeaponTypes: [],
  revision: 3
}
const snapshot: JobDataSnapshot = {
  jobs: [baseline],
  drafts: [baseline],
  weaponTypes: [],
  jobGroups: [
    {
      source: 'database',
      classKey: 'hero',
      representativeJobId: '112',
      representativeName: '히어로',
      affiliation: 'adventurer',
      classGroup: ['전사'],
      databaseRevision: 3,
      advancements: []
    }
  ]
}

let root: Root
let container: HTMLElement
let requestClose: () => void
let temp: JobEditorDraft | null
const api = {
  listJobData: vi.fn(async () => snapshot),
  getJobCatalog: vi.fn(async () => null),
  readJobEditorDraft: vi.fn(async () => temp),
  listJobEditorDrafts: vi.fn(async () =>
    temp
      ? [
          {
            jobId: temp.jobId,
            classKey: temp.classKey,
            version: temp.version,
            savedAt: temp.savedAt
          }
        ]
      : []
  ),
  writeJobEditorDraft: vi.fn(async (input: JobEditorDraftInput) => {
    temp = { ...input, savedAt: '2026-12-15T00:00:00.000Z' }
  }),
  clearJobEditorDraft: vi.fn(async () => {
    temp = null
  }),
  savePendingJobEdit: vi.fn(async ({ draft }: { draft: JobDraft }) => draft),
  setJobEditorCloseGuard: vi.fn(async () => {}),
  confirmJobEditorClose: vi.fn(async () => {}),
  onJobEditorCloseRequest: (listener: () => void) => {
    requestClose = listener
    return () => {}
  }
}

// jsdom has the dialog element but does not implement its modal methods.
Object.defineProperties(HTMLDialogElement.prototype, {
  showModal: {
    value(this: HTMLDialogElement) {
      this.open = true
    }
  },
  close: {
    value(this: HTMLDialogElement) {
      this.open = false
    }
  }
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers()
  vi.stubGlobal('React', React)
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('api', api)
  vi.stubGlobal(
    'confirm',
    vi.fn(() => true)
  )
  temp = null
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

async function openEditor(): Promise<void> {
  await act(async () => {
    root.render(
      createElement(
        MemoryRouter,
        { initialEntries: ['/class/edit/112'] },
        createElement(
          Routes,
          null,
          createElement(Route, {
            path: '/class/edit/:jobId',
            element: createElement(JobEditView, { version: '1.2.3' })
          }),
          createElement(Route, { path: '/class', element: '직업 목록' })
        )
      )
    )
  })
}

function englishName(): HTMLInputElement {
  const field = Array.from(container.querySelectorAll('label')).find((label) =>
    label.textContent?.includes('직업 영문명')
  )
  const input = field?.querySelector('input')
  if (!input) throw new Error('직업 영문명 입력이 없습니다.')
  return input
}

async function inputName(name: string): Promise<void> {
  await act(async () => {
    const input = englishName()
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, name)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function click(text: string): Promise<void> {
  const button = Array.from(container.querySelectorAll('button')).find(
    (candidate) => candidate.textContent?.trim() === text
  )
  if (!button) throw new Error(`버튼이 없습니다: ${text}`)
  await act(async () => button.click())
}

async function waitForTempSave(): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(700)
  })
}

it('clears temporary input on confirmed list navigation and retains it on cancel', async () => {
  await openEditor()
  await inputName('Unsubmitted')
  await waitForTempSave()
  expect(temp?.draft.englishName).toBe('Unsubmitted')
  expect(api.savePendingJobEdit).not.toHaveBeenCalled()

  vi.mocked(window.confirm).mockReturnValueOnce(false)
  await click('목록으로')
  expect(englishName().value).toBe('Unsubmitted')
  expect(temp).not.toBeNull()
  await click('목록으로')
  expect(window.confirm).toHaveBeenLastCalledWith(
    '저장하지 않은 변경이 있습니다. 변경을 버리고 나갈까요?'
  )
  expect(container.textContent).toBe('직업 목록')
  expect(temp).toBeNull()
  expect(api.savePendingJobEdit).not.toHaveBeenCalled()
})

it('rehydrates temporary input against the new baseline and explicitly saves it', async () => {
  temp = {
    jobId: '112',
    classKey: 'hero',
    version: '1.2.3',
    savedAt: '2026-12-15T00:00:00.000Z',
    baseline: { ...baseline, revision: 2, subStat: 'LUK' },
    draft: { ...baseline, revision: 2, subStat: 'LUK', englishName: 'Recovered Hero' }
  }
  await openEditor()
  expect(container.textContent).toContain('그 사이 저장된 내용이 바뀌었습니다.')
  await click('복구')
  expect(englishName().value).toBe('Recovered Hero')
  expect(api.savePendingJobEdit).not.toHaveBeenCalled()
  await click('저장하기')
  expect(api.savePendingJobEdit).toHaveBeenCalledExactlyOnceWith({
    version: '1.2.3',
    classKey: 'hero',
    draft: { ...baseline, englishName: 'Recovered Hero' }
  })
  expect(temp).toBeNull()
  await waitForTempSave()
  expect(temp).toBeNull()
})

it('keeps the window open on cancel, validation failure and save failure, then closes on save', async () => {
  await openEditor()
  await inputName('')
  expect(api.setJobEditorCloseGuard).toHaveBeenLastCalledWith(true)
  await act(async () => requestClose())
  await click('취소')
  expect(container.querySelector('dialog')).toBeNull()
  expect(api.confirmJobEditorClose).not.toHaveBeenCalled()

  await act(async () => requestClose())
  await click('저장')
  expect(container.textContent).toContain('영문 이름을 입력하세요.')
  expect(api.savePendingJobEdit).not.toHaveBeenCalled()
  expect(api.confirmJobEditorClose).not.toHaveBeenCalled()

  await inputName('Hero Updated')
  api.savePendingJobEdit.mockRejectedValueOnce(new Error('저장 실패'))
  await act(async () => requestClose())
  await click('저장')
  expect(container.textContent).toContain('저장 실패')
  expect(api.confirmJobEditorClose).not.toHaveBeenCalled()

  await waitForTempSave()
  await act(async () => requestClose())
  await click('저장')
  expect(temp).toBeNull()
  expect(api.confirmJobEditorClose).toHaveBeenCalledTimes(1)
})

it('clears the temporary draft before closing without saving', async () => {
  await openEditor()
  await inputName('Discard on close')
  await waitForTempSave()
  await act(async () => requestClose())
  await click('버리고 종료')
  expect(temp).toBeNull()
  expect(api.savePendingJobEdit).not.toHaveBeenCalled()
  expect(api.clearJobEditorDraft).toHaveBeenCalledBefore(api.confirmJobEditorClose)
})

it('offers to open a startup recovery draft in its registered version', async () => {
  temp = {
    jobId: '112',
    classKey: 'hero',
    version: '1.2.3',
    baseline,
    draft: { ...baseline, englishName: 'Recovered Hero' },
    savedAt: '2026-12-15T00:00:00.000Z'
  }
  const version: VersionContextValue = {
    currentVersion: '1.2.4',
    versions: ['1.2.3', '1.2.4'],
    registeredVersions: [],
    versionStatus: 'ready',
    compareVersion: '',
    changeCurrentVersion: vi.fn(),
    changeCompareVersion: vi.fn(),
    refreshVersions: vi.fn()
  }
  const push = vi.fn<(notice: PushNotification) => void>()
  const navigate = vi.fn()
  const guard = vi.fn(async (action: () => void) => action())
  const setError = vi.fn()

  function Notice(): null {
    useJobEditorDraftNotice(version, push, guard, navigate, setError)
    return null
  }
  await act(async () => root.render(createElement(Notice)))
  expect(push).toHaveBeenCalledTimes(1)
  const [notice] = push.mock.calls[0]
  expect(notice.title).toBe('저장하지 않은 직업 편집 1건')
  expect(notice.action?.label).toBe('에디터 열기')
  if (notice.action && 'run' in notice.action) notice.action.run()
  expect(guard).toHaveBeenCalledTimes(1)
  expect(version.changeCurrentVersion).toHaveBeenCalledWith('1.2.3')
  expect(navigate).toHaveBeenCalledWith('/class/edit/112')
})
