import type { AttackSource } from '../shared/skill-attack'
import type { StatRequest, StatSheet } from '../shared/skill-stats'
import type { DetailResult, ReleaseCheckResult, UpdateOptions, UpdateResult } from '../shared/news'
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
import type { SkillBondData } from '../shared/skill-bonds'
import type { CoreAssignRequest, CoreCandidate, CoreList, CoreTier } from '../shared/skill-cores'
import type { ReadContext } from '../shared/compare-context'
import type {
  JobEditorDraft,
  JobEditorDraftInput,
  JobEditorDraftSummary
} from '../shared/job-editor-drafts'
import type { JobDbApplyResult, JobDbPreview } from '../shared/job-db'
type DataFileInfo = {
  name: string
  path: string
  format: 'csv' | 'json'
  size: number
  modifiedAt: string
}

type DataFileKind = 'equipment' | 'skill' | 'class' | 'monster' | 'unknown'

type DataFileClassification = {
  kind: DataFileKind
  confidence: number
  probabilities: Record<DataFileKind, number>
  model: string
  usage: {
    inputTokens: number
    outputTokens: number
  }
}

type MapleAdminApi = import('../shared/equipment-browser').EquipmentApi & {
  openDataFile: () => Promise<DataFileInfo | null>
  openDataDirectory: () => Promise<DataDirectoryInfo | null>
  exportClientSkillTables: (request?: {
    folder: string
    version: string
  }) => Promise<DataDirectoryInfo>
  pickExportClient: () => Promise<TooltipClient | null>
  onClientSkillTableExportProgress: (
    listener: (progress: ClientSkillTableExportProgress) => void
  ) => () => void
  classifyDataFile: (filePath: string) => Promise<DataFileClassification>
  convertDataFile: (request: DataFileConversionRequest) => Promise<DataFileConversionResult>
  cancelDataFileConversion: (sessionId: string) => Promise<boolean>
  onDataFileConversionProgress: (
    listener: (progress: DataFileConversionProgress) => void
  ) => () => void
  registerSavedGameData: (
    sessionId: string
  ) => Promise<import('../shared/data-import').GameDataRegistration>
  convertDataDirectory: (
    request: DataDirectoryConversionRequest
  ) => Promise<DataDirectoryConversionResult>
  onDataDirectoryConversionProgress: (
    listener: (progress: DataDirectoryConversionProgress) => void
  ) => () => void
  matchEquipment: import('../shared/gear-tooltip').MatchEquipment
  character: import('../shared/character-search').CharacterApi
  hyperRankers: import('../shared/hyper-rankers').HyperRankerApi
  view: {
    on(
      channel: 'zoom' | 'zoom-reset' | 'escape' | 'fullscreen',
      listener: (value?: string) => void
    ): () => void
  }
  listUpdateNotices: (options?: UpdateOptions) => Promise<UpdateResult>
  /** 공지 본문(앱 안에서 보기) */
  getUpdateNoticeDetail: (noticeId: number) => Promise<DetailResult>
  /** 새 패치를 찾아 기록하고 새로 넣은 것을 돌려준다(REQ005) */
  checkClientReleases: () => Promise<ReleaseCheckResult>
  checkApiDocs: () => Promise<import('../shared/api-docs').ApiDocCheckResult>
  /** 지금까지 감지한 Open API 문서 변경 기록 */
  apiDocsLog: () => Promise<import('../shared/api-docs').ApiDocLog>
  /** Open API 공지사항(메이플스토리 분류) 확인. 새 공지 id를 fresh로 돌려준다 */
  checkApiNotices: () => Promise<import('../shared/api-notices').ApiNoticeCheckResult>
  /** 테스트월드 소식(공식 홈페이지 HTML) */
  listTestworldNotices: (options?: UpdateOptions) => Promise<UpdateResult>
  getTestworldNoticeDetail: (noticeId: number) => Promise<DetailResult>
  openOfficialPage: (url: string) => Promise<void>
  listPatches: (refresh?: boolean) => Promise<PatchListResult>
  getPatchDetail: (version: string) => Promise<PatchDetailResult>
  getTooltipSettings: () => Promise<TooltipSettings>
  pickTooltipClient: () => Promise<TooltipClient | null>
  runTooltipCompare: (request: TooltipRunRequest) => Promise<TooltipResultSummary>
  onTooltipCompareProgress: (listener: (progress: TooltipRunProgress) => void) => () => void
  listTooltipResults: () => Promise<TooltipResultSummary[]>
  listTooltipImages: (name: string) => Promise<TooltipImage[]>
  getTooltipImage: (name: string, file: string) => Promise<string>
  listDataVersions: () => Promise<string[]>
  listJobData: (version: string) => Promise<JobDataSnapshot>
  /** 스킬 페이지용 직업 목록(버전별 로컬 캐시 우선) */
  listSkillJobs: (version: string) => Promise<SkillJobList>
  previewJobDb: () => Promise<JobDbPreview>
  applyJobDb: (hash: string) => Promise<JobDbApplyResult>
  acknowledgeJobChange: (version: string, jobId: string) => Promise<JobCatalog>
  getJobCatalog: () => Promise<JobCatalog>
  setJobsHidden: (request: SetJobsHiddenRequest) => Promise<JobCatalog>
  addAffiliation: (request: TaxonomyOption) => Promise<JobCatalog>
  addRace: (request: TaxonomyOption) => Promise<JobCatalog>
  promoteJobs: (version: string, request: PromoteJobsRequest) => Promise<JobCatalog>
  attachJobs: (version: string, request: AttachJobsRequest) => Promise<JobCatalog>
  addPendingWeaponType: (request: NewWeaponType) => Promise<JobCatalog>
  setJobConfirmation: (classKey: string, confirmed: boolean | null) => Promise<JobCatalog>
  changeJobClassKey: (from: string, to: string) => Promise<JobCatalog>
  demoteClass: (classKey: string) => Promise<JobCatalog>
  skillGroupDetail: (request: SkillDetailRequest) => Promise<SkillDetail>
  listLinkSkills: () => Promise<LinkSkill[]>
  listSkillMemos: () => Promise<SkillMemo[]>
  listSkillBonds: (version: string) => Promise<SkillBondData>
  saveSkillMemo: (skillId: string, memo: string) => Promise<SkillMemo | null>
  /** 코어 점검 > 미배정 후보(직업군 코어 중 직업에 배정 안 된 것) */
  listCoreCandidates: (
    version: string
  ) => Promise<{ candidates: CoreCandidate[]; origin: 'db' | 'json' }>
  /** 직업에 5차 스킬 코어 배정 · 취소(DB, revision 기록) */
  assignFifthSkillCore: (request: CoreAssignRequest) => Promise<{ created: boolean }>
  unassignFifthSkillCore: (request: CoreAssignRequest) => Promise<{ deleted: boolean }>
  listSkillCores: (version: string, tier: CoreTier) => Promise<CoreList>
  listSkillGroups: (version?: string, options?: GroupListOptions) => Promise<GroupData>
  applySkillGroupChanges: (version: string, action: GroupAction) => Promise<GroupResult>
  listSkillData: (request: ListSkillDataRequest) => Promise<SkillSummary[]>
  listPreviewFiles: ListPreviewFiles
  readPreview: ReadPreview
  readCompareContext: ReadContext
  listSkillLevels: (request: ListSkillLevelsRequest) => Promise<SkillLevel[]>
  listSkillAttacks: (request: StatRequest) => Promise<Record<string, AttackSource>>
  listSkillStats: (request: StatRequest) => Promise<StatSheet>
  readSkillTooltip: (request: StatRequest) => Promise<string | null>
  renderSkillTooltips: (request: StatRequest) => Promise<string>
  onSkillTooltipProgress: (listener: (message: string) => void) => () => void
  listSkillImages: (request: ListSkillImagesRequest) => Promise<SkillImageData[]>
  extractSkillImages: (request: ExtractSkillImagesRequest) => Promise<ExtractSkillImagesResult>
  extractAllSkillImages: (
    request: ExtractAllSkillImagesRequest
  ) => Promise<ExtractSkillImagesResult>
  getInstalledClientVersion: () => Promise<InstalledClientVersion>
  getWcr2Status: (force?: boolean) => Promise<Wcr2Status>
  updateWcr2: () => Promise<Wcr2UpdateResult>
  onWcr2UpdateProgress: (listener: (progress: Wcr2UpdateProgress) => void) => () => void
  onSkillImageExtractionProgress: (
    listener: (progress: SkillImageExtractionProgress) => void
  ) => () => void
  previewJobDraftRecovery: (version: string) => Promise<JobDraftRecoveryPreview>
  copySelectedJobDraftRecovery: (
    request: CopySelectedJobDraftRecoveryRequest
  ) => Promise<CopySelectedJobDraftRecoveryResult>
  writeJobEditorDraft: (input: JobEditorDraftInput) => Promise<void>
  readJobEditorDraft: (classKey: string) => Promise<JobEditorDraft | null>
  clearJobEditorDraft: (classKey: string) => Promise<void>
  listJobEditorDrafts: () => Promise<JobEditorDraftSummary[]>
  setJobEditorCloseGuard: (enabled: boolean) => Promise<void>
  confirmJobEditorClose: () => Promise<void>
  onJobEditorCloseRequest: (listener: () => void) => () => void
  savePendingJobEdit: (request: SaveJobDraftRequest) => Promise<JobDraft>
  clearPendingJobEdit: (classKey: string) => Promise<JobCatalog>
  listRegisteredDataVersions: () => Promise<RegisteredDataVersion[]>
  updateDataVersionReleaseDate: (request: UpdateDataVersionReleaseDateRequest) => Promise<void>
  copyDataVersion: (request: CopyDataVersionRequest) => Promise<void>
  deleteDataVersion: (request: DeleteDataVersionRequest) => Promise<void>
  listComparableFiles: (request: ListComparableFilesRequest) => Promise<string[]>
  compareRawData: (request: CompareRawDataRequest) => Promise<RawDataComparison>
  saveRawDataDiff: (
    request: SaveRawDataDiffRequest
  ) => Promise<{ status: 'created' | 'reused' | 'replaced'; result: RawDataComparison }>
  openRawDataDiff: (request: CompareRawDataRequest) => Promise<RawDataComparison | null>
  validateDataVersion: (request: DataValidationRequest) => Promise<DataValidationRunResult>
  cancelDataValidation: (sessionId: string) => Promise<boolean>
  updateDataValidationWarning: (
    request: DataValidationWarningAcknowledgementRequest
  ) => Promise<DataValidationReportUpdate>
  onDataValidationProgress: (listener: (progress: DataValidationProgress) => void) => () => void
  captureScreenshot: () => Promise<ScreenshotCaptureResult>
  onScreenshotCaptured: (listener: (event: ScreenshotCaptureEvent) => void) => () => void
}

declare global {
  interface Window {
    api: MapleAdminApi
  }
}

export {}
import type {
  AttachJobsRequest,
  JobCatalog,
  PromoteJobsRequest,
  SetJobsHiddenRequest
} from '../shared/job-catalog'
import type { TaxonomyOption } from '../shared/job-taxonomy-options'
import type {
  ClientSkillTableExportProgress,
  DataDirectoryConversionProgress,
  DataDirectoryConversionRequest,
  DataDirectoryConversionResult,
  DataDirectoryInfo,
  DataFileConversionProgress,
  DataFileConversionRequest,
  DataFileConversionResult
} from '../shared/data-import'
import type {
  CompareRawDataRequest,
  ListComparableFilesRequest,
  RawDataComparison,
  SaveRawDataDiffRequest
} from '../shared/raw-data-diff'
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
import type {
  TooltipClient,
  TooltipImage,
  TooltipResultSummary,
  TooltipRunProgress,
  TooltipRunRequest,
  TooltipSettings
} from '../shared/patch-tooltips'
import type { PatchDetailResult, PatchListResult } from '../shared/patch-view'
import type { Wcr2Status, Wcr2UpdateProgress, Wcr2UpdateResult } from '../shared/wcr2'
import type { ScreenshotCaptureEvent, ScreenshotCaptureResult } from '../shared/screenshot'
import type {
  ListSkillDataRequest,
  ListSkillLevelsRequest,
  SkillLevel,
  SkillSummary
} from '../shared/skill-data'
import type {
  ExtractAllSkillImagesRequest,
  ExtractSkillImagesRequest,
  ExtractSkillImagesResult,
  InstalledClientVersion,
  ListSkillImagesRequest,
  SkillImageData,
  SkillImageExtractionProgress
} from '../shared/skill-images'
import type {
  CopyDataVersionRequest,
  DeleteDataVersionRequest,
  RegisteredDataVersion,
  UpdateDataVersionReleaseDateRequest
} from '../shared/data-versions'
import type {
  DataValidationProgress,
  DataValidationRequest,
  DataValidationRunResult,
  DataValidationReportUpdate,
  DataValidationWarningAcknowledgementRequest
} from '../shared/data-validation'
import type { ListPreviewFiles, ReadPreview } from '../shared/raw-data-preview'
