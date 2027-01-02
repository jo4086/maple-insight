import type { AttackSource } from '../shared/skill-attack'
import { contextBridge, ipcRenderer } from 'electron'

import type { ReadContext } from '../shared/compare-context'
import type {
  ClientSkillTableExportProgress,
  DataDirectoryConversionProgress,
  DataDirectoryConversionRequest,
  DataDirectoryInfo,
  DataFileConversionProgress,
  DataFileConversionRequest
} from '../shared/data-import'
import type {
  DataValidationProgress,
  DataValidationRequest,
  DataValidationRunResult,
  DataValidationReportUpdate,
  DataValidationWarningAcknowledgementRequest
} from '../shared/data-validation'
import type {
  CopyDataVersionRequest,
  DeleteDataVersionRequest,
  RegisteredDataVersion,
  UpdateDataVersionReleaseDateRequest
} from '../shared/data-versions'
import type {
  AttachJobsRequest,
  JobCatalog,
  PromoteJobsRequest,
  SetJobsHiddenRequest
} from '../shared/job-catalog'
import type {
  CopySelectedJobDraftRecoveryRequest,
  CopySelectedJobDraftRecoveryResult,
  JobDataSnapshot,
  SkillJobList,
  JobDraft,
  JobDraftRecoveryPreview,
  NewWeaponType,
  SaveJobDraftRequest
} from '../shared/job-data'
import type { JobDbApplyResult, JobDbPreview } from '../shared/job-db'
import type {
  JobEditorDraft,
  JobEditorDraftInput,
  JobEditorDraftSummary
} from '../shared/job-editor-drafts'
import type { TaxonomyOption } from '../shared/job-taxonomy-options'
import type { DetailResult, ReleaseCheckResult, UpdateOptions, UpdateResult } from '../shared/news'
import type {
  TooltipClient,
  TooltipImage,
  TooltipResultSummary,
  TooltipRunProgress,
  TooltipRunRequest,
  TooltipSettings
} from '../shared/patch-tooltips'
import type { PatchDetailResult, PatchListResult } from '../shared/patch-view'
import type {
  CompareRawDataRequest,
  ListComparableFilesRequest,
  RawDataComparison,
  SaveRawDataDiffRequest
} from '../shared/raw-data-diff'
import type { ListPreviewFiles, ReadPreview } from '../shared/raw-data-preview'
import type { ScreenshotCaptureEvent, ScreenshotCaptureResult } from '../shared/screenshot'
import type { SkillBondData } from '../shared/skill-bonds'
import type { CoreAssignRequest, CoreCandidate, CoreList, CoreTier } from '../shared/skill-cores'
import type {
  ListSkillDataRequest,
  ListSkillLevelsRequest,
  SkillLevel,
  SkillSummary
} from '../shared/skill-data'
import type {
  GroupAction,
  GroupResult,
  GroupData,
  GroupListOptions,
  LinkSkill,
  SkillMemo,
  SkillDetailRequest,
  SkillDetail
} from '../shared/skill-groups'
import type {
  ExtractAllSkillImagesRequest,
  ExtractSkillImagesRequest,
  ExtractSkillImagesResult,
  InstalledClientVersion,
  ListSkillImagesRequest,
  SkillImageData,
  SkillImageExtractionProgress
} from '../shared/skill-images'
import type { StatRequest, StatSheet } from '../shared/skill-stats'
import type { Wcr2Status, Wcr2UpdateProgress, Wcr2UpdateResult } from '../shared/wcr2'

const api = {
  listEquipment: (version: string) => ipcRenderer.invoke('equipment:list', version),
  equipmentSetNames: (version: string) => ipcRenderer.invoke('equipment:sets', version),
  getEquipment: (version: string, id: number) => ipcRenderer.invoke('equipment:get', version, id),
  equipmentUiIcons: () => ipcRenderer.invoke('equipment:ui-icons'),
  equipmentIcons: (ids: number[]) => ipcRenderer.invoke('equipment:icons', ids),
  matchEquipment: ((request) =>
    ipcRenderer.invoke(
      'equipment:match',
      request
    )) satisfies import('../shared/gear-tooltip').MatchEquipment,
  /** 보기 조작(Ctrl+휠 · Ctrl+0 · Esc · Ctrl+Shift+F). 구독을 돌려받은 함수로 끊는다. */
  view: {
    on(
      channel: 'zoom' | 'zoom-reset' | 'escape' | 'fullscreen',
      listener: (value?: string) => void
    ) {
      const handler = (_: Electron.IpcRendererEvent, value?: string): void => listener(value)
      ipcRenderer.on('view:' + channel, handler)
      return () => ipcRenderer.removeListener('view:' + channel, handler)
    }
  },
  character: {
    search: (name) => ipcRenderer.invoke('character:search', name),
    history: () => ipcRenderer.invoke('character:history'),
    read: (file) => ipcRenderer.invoke('character:read', file),
    remove: (file) => ipcRenderer.invoke('character:remove', file),
    open: (url) => ipcRenderer.invoke('character:open', url),
    onProgress(listener) {
      const handler = (_: Electron.IpcRendererEvent, text: string): void => listener(text)
      ipcRenderer.on('character:progress', handler)
      return () => ipcRenderer.removeListener('character:progress', handler)
    }
  } satisfies import('../shared/character-search').CharacterApi,
  hyperRankers: {
    summary: (className) => ipcRenderer.invoke('hyper-rankers:summary', className),
    collect: (className, limit) => ipcRenderer.invoke('hyper-rankers:collect', className, limit),
    collectAll: (classNames, limit) =>
      ipcRenderer.invoke('hyper-rankers:collect-all', classNames, limit),
    onProgress(listener) {
      const handler = (_: Electron.IpcRendererEvent, text: string): void => listener(text)
      ipcRenderer.on('hyper-rankers:progress', handler)
      return () => ipcRenderer.removeListener('hyper-rankers:progress', handler)
    }
  } satisfies import('../shared/hyper-rankers').HyperRankerApi,
  listUpdateNotices: (options?: UpdateOptions): Promise<UpdateResult> =>
    ipcRenderer.invoke('news:list-updates', options),
  getUpdateNoticeDetail: (noticeId: number): Promise<DetailResult> =>
    ipcRenderer.invoke('news:get-update-detail', noticeId),
  checkClientReleases: (): Promise<ReleaseCheckResult> => ipcRenderer.invoke('news:check-releases'),
  checkApiDocs: (): Promise<import('../shared/api-docs').ApiDocCheckResult> =>
    ipcRenderer.invoke('news:check-api-docs'),
  apiDocsLog: (): Promise<import('../shared/api-docs').ApiDocLog> =>
    ipcRenderer.invoke('news:api-docs-log'),
  checkApiNotices: (): Promise<import('../shared/api-notices').ApiNoticeCheckResult> =>
    ipcRenderer.invoke('news:check-api-notices'),
  listTestworldNotices: (options?: UpdateOptions): Promise<UpdateResult> =>
    ipcRenderer.invoke('news:list-testworld', options),
  getTestworldNoticeDetail: (noticeId: number): Promise<DetailResult> =>
    ipcRenderer.invoke('news:get-testworld-detail', noticeId),
  openOfficialPage: (url: string): Promise<void> => ipcRenderer.invoke('news:open-official', url),
  listPatches: (refresh?: boolean): Promise<PatchListResult> =>
    ipcRenderer.invoke('patch-view:list', refresh),
  getPatchDetail: (version: string): Promise<PatchDetailResult> =>
    ipcRenderer.invoke('patch-view:detail', version),
  getTooltipSettings: (): Promise<TooltipSettings> => ipcRenderer.invoke('patch-tooltips:settings'),
  pickTooltipClient: (): Promise<TooltipClient | null> =>
    ipcRenderer.invoke('patch-tooltips:pick-client'),
  runTooltipCompare: (request: TooltipRunRequest): Promise<TooltipResultSummary> =>
    ipcRenderer.invoke('patch-tooltips:run', request),
  onTooltipCompareProgress: (listener: (progress: TooltipRunProgress) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, progress: TooltipRunProgress): void =>
      listener(progress)
    ipcRenderer.on('patch-tooltips:run:progress', handler)
    return () => ipcRenderer.removeListener('patch-tooltips:run:progress', handler)
  },
  listTooltipResults: (): Promise<TooltipResultSummary[]> =>
    ipcRenderer.invoke('patch-tooltips:list'),
  listTooltipImages: (name: string): Promise<TooltipImage[]> =>
    ipcRenderer.invoke('patch-tooltips:images', name),
  getTooltipImage: (name: string, file: string): Promise<string> =>
    ipcRenderer.invoke('patch-tooltips:image', name, file),
  openDataFile: () => ipcRenderer.invoke('data-file:open'),
  openDataDirectory: () => ipcRenderer.invoke('data-directory:open'),
  exportClientSkillTables: (request?: {
    folder: string
    version: string
  }): Promise<DataDirectoryInfo> => ipcRenderer.invoke('client-skill-tables:export', request),
  pickExportClient: (): Promise<TooltipClient | null> =>
    ipcRenderer.invoke('client-skill-tables:pick-client'),
  onClientSkillTableExportProgress: (
    listener: (progress: ClientSkillTableExportProgress) => void
  ): (() => void) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      progress: ClientSkillTableExportProgress
    ): void => listener(progress)
    ipcRenderer.on('client-skill-tables:export:progress', handler)
    return () => ipcRenderer.removeListener('client-skill-tables:export:progress', handler)
  },
  classifyDataFile: (filePath: string) => ipcRenderer.invoke('data-file:classify', filePath),
  convertDataFile: (request: DataFileConversionRequest) =>
    ipcRenderer.invoke('data-file:convert', request),
  cancelDataFileConversion: (sessionId: string) =>
    ipcRenderer.invoke('data-file:convert:cancel', sessionId),
  onDataFileConversionProgress: (
    listener: (progress: DataFileConversionProgress) => void
  ): (() => void) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      progress: DataFileConversionProgress
    ): void => listener(progress)

    ipcRenderer.on('data-file:convert:progress', handler)
    return () => ipcRenderer.removeListener('data-file:convert:progress', handler)
  },
  registerSavedGameData: (sessionId: string) =>
    ipcRenderer.invoke('data-directory:register', sessionId),
  convertDataDirectory: (request: DataDirectoryConversionRequest) =>
    ipcRenderer.invoke('data-directory:convert', request),
  onDataDirectoryConversionProgress: (
    listener: (progress: DataDirectoryConversionProgress) => void
  ): (() => void) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      progress: DataDirectoryConversionProgress
    ): void => listener(progress)

    ipcRenderer.on('data-directory:convert:progress', handler)
    return () => ipcRenderer.removeListener('data-directory:convert:progress', handler)
  },
  listDataVersions: (): Promise<string[]> => ipcRenderer.invoke('data-version:list'),
  listJobData: (version: string): Promise<JobDataSnapshot> =>
    ipcRenderer.invoke('job-data:list', version),
  listSkillJobs: (version: string): Promise<SkillJobList> =>
    ipcRenderer.invoke('skill-jobs:list', version),
  previewJobDb: (): Promise<JobDbPreview> => ipcRenderer.invoke('job-db:preview'),
  applyJobDb: (hash: string): Promise<JobDbApplyResult> => ipcRenderer.invoke('job-db:apply', hash),
  acknowledgeJobChange: (version: string, jobId: string): Promise<JobCatalog> =>
    ipcRenderer.invoke('job-catalog:acknowledge', version, jobId),
  getJobCatalog: (): Promise<JobCatalog> => ipcRenderer.invoke('job-catalog:get'),
  setJobsHidden: (request: SetJobsHiddenRequest): Promise<JobCatalog> =>
    ipcRenderer.invoke('job-catalog:set-hidden', request),
  addAffiliation: (request: TaxonomyOption): Promise<JobCatalog> =>
    ipcRenderer.invoke('job-catalog:add-affiliation', request),
  addRace: (request: TaxonomyOption): Promise<JobCatalog> =>
    ipcRenderer.invoke('job-catalog:add-race', request),
  promoteJobs: (version: string, request: PromoteJobsRequest): Promise<JobCatalog> =>
    ipcRenderer.invoke('job-catalog:promote', version, request),
  attachJobs: (version: string, request: AttachJobsRequest): Promise<JobCatalog> =>
    ipcRenderer.invoke('job-catalog:attach', version, request),
  addPendingWeaponType: (request: NewWeaponType): Promise<JobCatalog> =>
    ipcRenderer.invoke('job-catalog:add-pending-weapon-type', request),
  setJobConfirmation: (classKey: string, confirmed: boolean | null): Promise<JobCatalog> =>
    ipcRenderer.invoke('job-catalog:set-confirmation', classKey, confirmed),
  changeJobClassKey: (from: string, to: string): Promise<JobCatalog> =>
    ipcRenderer.invoke('job-catalog:change-key', from, to),
  demoteClass: (classKey: string): Promise<JobCatalog> =>
    ipcRenderer.invoke('job-catalog:demote', classKey),
  skillGroupDetail: (request: SkillDetailRequest): Promise<SkillDetail> =>
    ipcRenderer.invoke('skill-groups:detail', request),
  listLinkSkills: (): Promise<LinkSkill[]> => ipcRenderer.invoke('skill-groups:links'),
  listSkillMemos: (): Promise<SkillMemo[]> => ipcRenderer.invoke('skill-groups:memos'),
  listSkillBonds: (version: string): Promise<SkillBondData> =>
    ipcRenderer.invoke('skill-bonds:list', version),
  saveSkillMemo: (skillId: string, memo: string): Promise<SkillMemo | null> =>
    ipcRenderer.invoke('skill-groups:save-memo', skillId, memo),
  listCoreCandidates: (
    version: string
  ): Promise<{ candidates: CoreCandidate[]; origin: 'db' | 'json' }> =>
    ipcRenderer.invoke('skill-cores:candidates', version),
  assignFifthSkillCore: (request: CoreAssignRequest): Promise<{ created: boolean }> =>
    ipcRenderer.invoke('skill-cores:assign', request),
  unassignFifthSkillCore: (request: CoreAssignRequest): Promise<{ deleted: boolean }> =>
    ipcRenderer.invoke('skill-cores:unassign', request),
  listSkillCores: (version: string, tier: CoreTier): Promise<CoreList> =>
    ipcRenderer.invoke('skill-cores:list', version, tier),
  listSkillGroups: (version?: string, options?: GroupListOptions): Promise<GroupData> =>
    ipcRenderer.invoke('skill-groups:list', version, options),
  applySkillGroupChanges: (version: string, action: GroupAction): Promise<GroupResult> =>
    ipcRenderer.invoke('skill-groups:apply', version, action),
  listSkillData: (request: ListSkillDataRequest): Promise<SkillSummary[]> =>
    ipcRenderer.invoke('skill-data:list', request),
  listPreviewFiles: ((request) =>
    ipcRenderer.invoke('raw-data-preview:list-files', request)) satisfies ListPreviewFiles,
  readPreview: ((request) =>
    ipcRenderer.invoke('raw-data-preview:read', request)) satisfies ReadPreview,
  readCompareContext: ((request) =>
    ipcRenderer.invoke('raw-data-diff:context', request)) satisfies ReadContext,
  listSkillLevels: (request: ListSkillLevelsRequest): Promise<SkillLevel[]> =>
    ipcRenderer.invoke('skill-levels:list', request),
  listSkillAttacks: (request: StatRequest): Promise<Record<string, AttackSource>> =>
    ipcRenderer.invoke('skill-attacks:list', request),
  listSkillStats: (request: StatRequest): Promise<StatSheet> =>
    ipcRenderer.invoke('skill-stats:list', request),
  readSkillTooltip: (request: StatRequest): Promise<string | null> =>
    ipcRenderer.invoke('skill-stats:read', request),
  renderSkillTooltips: (request: StatRequest): Promise<string> =>
    ipcRenderer.invoke('skill-stats:render', request),
  onSkillTooltipProgress: (listener: (message: string) => void): (() => void) => {
    const handler = (_: Electron.IpcRendererEvent, message: string): void => listener(message)
    ipcRenderer.on('skill-stats:progress', handler)
    return () => ipcRenderer.removeListener('skill-stats:progress', handler)
  },
  listSkillImages: (request: ListSkillImagesRequest): Promise<SkillImageData[]> =>
    ipcRenderer.invoke('skill-images:list', request),
  extractSkillImages: (request: ExtractSkillImagesRequest): Promise<ExtractSkillImagesResult> =>
    ipcRenderer.invoke('skill-images:extract', request),
  extractAllSkillImages: (
    request: ExtractAllSkillImagesRequest
  ): Promise<ExtractSkillImagesResult> => ipcRenderer.invoke('skill-images:extract-all', request),
  getWcr2Status: (force?: boolean): Promise<Wcr2Status> =>
    ipcRenderer.invoke('wcr2:status', force === true),
  updateWcr2: (): Promise<Wcr2UpdateResult> => ipcRenderer.invoke('wcr2:update'),
  onWcr2UpdateProgress: (listener: (progress: Wcr2UpdateProgress) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, progress: Wcr2UpdateProgress): void =>
      listener(progress)
    ipcRenderer.on('wcr2:update:progress', handler)
    return () => ipcRenderer.removeListener('wcr2:update:progress', handler)
  },
  getInstalledClientVersion: (): Promise<InstalledClientVersion> =>
    ipcRenderer.invoke('skill-images:client-version'),
  onSkillImageExtractionProgress: (
    listener: (progress: SkillImageExtractionProgress) => void
  ): (() => void) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      progress: SkillImageExtractionProgress
    ): void => listener(progress)

    ipcRenderer.on('skill-images:extract:progress', handler)
    return () => ipcRenderer.removeListener('skill-images:extract:progress', handler)
  },
  previewJobDraftRecovery: (version: string): Promise<JobDraftRecoveryPreview> =>
    ipcRenderer.invoke('job-data:draft-recovery:preview', version),
  copySelectedJobDraftRecovery: (
    request: CopySelectedJobDraftRecoveryRequest
  ): Promise<CopySelectedJobDraftRecoveryResult> =>
    ipcRenderer.invoke('job-data:draft-recovery:copy-selected', request),
  writeJobEditorDraft: (input: JobEditorDraftInput): Promise<void> =>
    ipcRenderer.invoke('job-editor-drafts:write', input),
  readJobEditorDraft: (classKey: string): Promise<JobEditorDraft | null> =>
    ipcRenderer.invoke('job-editor-drafts:read', classKey),
  clearJobEditorDraft: (classKey: string): Promise<void> =>
    ipcRenderer.invoke('job-editor-drafts:clear', classKey),
  listJobEditorDrafts: (): Promise<JobEditorDraftSummary[]> =>
    ipcRenderer.invoke('job-editor-drafts:list'),
  setJobEditorCloseGuard: (enabled: boolean): Promise<void> =>
    ipcRenderer.invoke('job-editor:set-close-guard', enabled),
  confirmJobEditorClose: (): Promise<void> => ipcRenderer.invoke('job-editor:confirm-close'),
  onJobEditorCloseRequest: (listener: () => void): (() => void) => {
    const channel = 'job-editor:request-close'
    const onRequest = (): void => listener()
    ipcRenderer.on(channel, onRequest)
    return () => ipcRenderer.removeListener(channel, onRequest)
  },
  savePendingJobEdit: (request: SaveJobDraftRequest): Promise<JobDraft> =>
    ipcRenderer.invoke('job-catalog:save-edit', request),
  clearPendingJobEdit: (classKey: string): Promise<JobCatalog> =>
    ipcRenderer.invoke('job-catalog:clear-edit', classKey),
  listRegisteredDataVersions: (): Promise<RegisteredDataVersion[]> =>
    ipcRenderer.invoke('data-version:list-registered'),
  updateDataVersionReleaseDate: (request: UpdateDataVersionReleaseDateRequest): Promise<void> =>
    ipcRenderer.invoke('data-version:update-release-date', request),
  copyDataVersion: (request: CopyDataVersionRequest): Promise<void> =>
    ipcRenderer.invoke('data-version:copy', request),
  deleteDataVersion: (request: DeleteDataVersionRequest): Promise<void> =>
    ipcRenderer.invoke('data-version:delete', request),
  listComparableFiles: (request: ListComparableFilesRequest): Promise<string[]> =>
    ipcRenderer.invoke('raw-data-diff:list-comparable-files', request),
  compareRawData: (request: CompareRawDataRequest): Promise<RawDataComparison> =>
    ipcRenderer.invoke('raw-data-diff:compare', request),
  saveRawDataDiff: (
    request: SaveRawDataDiffRequest
  ): Promise<{ status: 'created' | 'reused' | 'replaced'; result: RawDataComparison }> =>
    ipcRenderer.invoke('raw-data-diff:save', request),
  openRawDataDiff: (request: CompareRawDataRequest): Promise<RawDataComparison | null> =>
    ipcRenderer.invoke('raw-data-diff:open', request),
  validateDataVersion: (request: DataValidationRequest): Promise<DataValidationRunResult> =>
    ipcRenderer.invoke('data-validation:run', request),
  cancelDataValidation: (sessionId: string): Promise<boolean> =>
    ipcRenderer.invoke('data-validation:cancel', sessionId),
  updateDataValidationWarning: (
    request: DataValidationWarningAcknowledgementRequest
  ): Promise<DataValidationReportUpdate> =>
    ipcRenderer.invoke('data-validation:warning:update', request),
  onDataValidationProgress: (
    listener: (progress: DataValidationProgress) => void
  ): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, progress: DataValidationProgress): void =>
      listener(progress)

    ipcRenderer.on('data-validation:progress', handler)
    return () => ipcRenderer.removeListener('data-validation:progress', handler)
  },
  captureScreenshot: (): Promise<ScreenshotCaptureResult> =>
    ipcRenderer.invoke('screenshot:capture'),
  onScreenshotCaptured: (listener: (event: ScreenshotCaptureEvent) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, result: ScreenshotCaptureEvent): void =>
      listener(result)

    ipcRenderer.on('screenshot:captured', handler)
    return () => ipcRenderer.removeListener('screenshot:captured', handler)
  }
}

contextBridge.exposeInMainWorld('api', api)
