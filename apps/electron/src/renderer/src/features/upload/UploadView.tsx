import { useState } from 'react'

import type { GameDataRegistration } from '../../../../shared/data-import'
import type { TooltipClient } from '../../../../shared/patch-tooltips'
import type { InstalledClientVersion } from '../../../../shared/skill-images'
import { getErrorMessage } from '../../shared/lib/error-message'
import { formatBytes } from '../../shared/lib/format-bytes'
import type {
  ClientSkillTableExportProgress,
  DataDirectoryConversionProgress,
  DataDirectoryConversionResult,
  DataDirectoryInfo
} from '../../shared/types/data-file'

import { uploadDate } from './release-date'
import { ReleaseDateSelect } from './ReleaseDateSelect'

export function UploadView({
  directory,
  isConverting,
  conversionProgress,
  conversionResult,
  targetVersion,
  releasedOn,
  clientVersion,
  isExportingClient,
  clientExportProgress,
  onExportFromClient,
  onExportFromPath,
  registration,
  onRetry,
  onConvert,
  onCancelConversion,
  onReleasedOnChange
}: {
  directory: DataDirectoryInfo | null
  isConverting: boolean
  conversionProgress: DataDirectoryConversionProgress | null
  conversionResult: DataDirectoryConversionResult | null
  targetVersion: string
  releasedOn: string
  clientVersion: InstalledClientVersion | null
  isExportingClient: boolean
  clientExportProgress: ClientSkillTableExportProgress | null
  onExportFromClient: () => void
  /** 폴더 선택으로 고른 클라이언트(백업 · 테섭)에서 추출 */
  onExportFromPath: (folder: string, version: string) => void
  registration: GameDataRegistration | 'pending' | null
  onRetry: () => void
  onConvert: () => void
  onCancelConversion: () => void
  onReleasedOnChange: (value: string) => void
}): React.JSX.Element {
  const [picked, setPicked] = useState<TooltipClient>()
  const [pickError, setPickError] = useState('')
  const [picking, setPicking] = useState(false)

  async function pickClient(): Promise<void> {
    setPickError('')
    setPicking(true)
    try {
      const found = await window.api.pickExportClient()
      if (found) setPicked(found)
    } catch (caught) {
      setPickError(getErrorMessage(caught))
    } finally {
      setPicking(false)
    }
  }

  const { hint } = uploadDate(directory?.clientPatch)
  return (
    <>
      <section
        className={`flex min-h-[330px] flex-col items-center justify-center rounded-app border border-dashed p-11 text-center ${directory ? 'border-app-accent-border' : 'border-app-border-strong'} bg-[radial-gradient(circle_at_50%_45%,var(--color-app-accent-bg),var(--color-app-surface)_58%)]`}
      >
        <div className="mb-4 grid h-14 w-14 place-items-center rounded-app border border-app-accent-border bg-app-accent-bg text-[26px] text-app-accent">
          ⇧
        </div>
        {directory ? (
          <>
            <span className="mb-2 rounded-app bg-app-accent-bg px-2 py-1 text-caption font-bold text-app-accent">
              CSV {directory.fileCount}개
            </span>
            <h2 className="mb-1 text-[17px] font-bold">{directory.name}</h2>
            <p className="section-description">
              {formatBytes(directory.size)} ·{' '}
              {new Date(directory.modifiedAt).toLocaleString('ko-KR')}
            </p>
            <code className="my-3 max-w-[650px] overflow-hidden text-ellipsis whitespace-nowrap text-small text-app-muted">
              {directory.path}
            </code>
          </>
        ) : (
          <>
            <h2 className="mb-1 text-[17px] font-bold">클라이언트 폴더 선택</h2>
            <p className="section-description">
              클라이언트 폴더(예: D:\Game\MapleT, E:\MapleArchive\KMST\1.2.192)를 고르면
              Data\Base\Base.wz를 찾아 직업·스킬 CSV 6개를 추출합니다. Data나 Data\Base를 골라도
              됩니다.
            </p>
          </>
        )}
        <div className="mt-5 flex gap-2.5">
          <button
            className="action-primary"
            disabled={isConverting || isExportingClient || picking}
            onClick={() => void pickClient()}
          >
            {picking ? '확인 중…' : directory ? '다른 폴더 선택' : '폴더 선택'}
          </button>
          <button
            className="action-secondary"
            disabled={isConverting || isExportingClient || clientVersion?.status !== 'detected'}
            onClick={onExportFromClient}
          >
            {isExportingClient ? '클라이언트에서 추출 중…' : '설치된 클라이언트에서 추출'}
          </button>
        </div>
        <ClientExportStatus
          clientVersion={clientVersion}
          isExporting={isExportingClient}
          progress={clientExportProgress}
        />
        {pickError && (
          <p role="alert" className="mt-3 text-small text-app-danger">
            {pickError}
          </p>
        )}
        {picked && (
          <PickedClientExport
            key={picked.folder}
            client={picked}
            disabled={isConverting || isExportingClient}
            onExport={(version) => {
              onExportFromPath(picked.folder, version)
              setPicked(undefined)
            }}
          />
        )}
      </section>

      {directory && (
        <section className="mt-4 rounded-app border border-app-border bg-app-surface p-5">
          <div className="flex items-end justify-between gap-4">
            <div>
              <span className="page-eyebrow">DISCOVERED CSV</span>
              <h2 className="section-title mt-2">가져올 파일 {directory.fileCount}개</h2>
            </div>
            <span className="text-small text-app-muted">총 {formatBytes(directory.size)}</span>
          </div>
          <div className="mt-3 max-h-56 overflow-auto rounded-app border border-app-border bg-app-input">
            {directory.files.map((file) => (
              <div
                className="flex items-center justify-between gap-5 border-b border-app-border px-3 py-2.5 last:border-b-0"
                key={file.relativePath}
              >
                <code className="truncate text-small text-app-text">{file.relativePath}</code>
                <span className="shrink-0 text-caption text-app-muted">
                  {formatBytes(file.size)}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-4 grid items-start gap-3 border-t border-app-border pt-4 sm:grid-cols-[minmax(0,160px)_minmax(0,1fr)_auto]">
            <label className="grid self-start gap-1.5">
              <span className="field-label">서버 환경</span>
              <span className="flex h-10 items-center rounded-app border border-app-border-strong bg-app-input px-3 text-body text-app-text">
                {directory.environment === 'test' ? '테스트 서버' : '실제 서버'}
              </span>
            </label>
            <div className="grid self-start gap-1.5">
              <span className="field-label">게임사 업데이트 날짜 (선택)</span>
              <ReleaseDateSelect
                disabled={isConverting}
                value={releasedOn}
                onChange={onReleasedOnChange}
              />
              {hint && <span className="text-small text-app-muted">{hint}</span>}
            </div>
            {/* 날짜를 고른 다음 바로 누르도록 같은 줄 끝에 둔다. 라벨 높이만큼 내려 입력 칸과 맞춘다. */}
            <div className="flex self-start sm:pt-[22px]">
              {registration === 'pending' ? (
                <button className="action-primary" disabled>
                  DB 등록 중…
                </button>
              ) : isConverting ? (
                <button className="action-danger min-h-10" onClick={onCancelConversion}>
                  저장 중 · 취소
                </button>
              ) : (
                <button
                  className="h-10 whitespace-nowrap rounded-app border border-app-info-border bg-app-info-bg px-4 text-body font-bold text-app-info hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={!targetVersion || isExportingClient}
                  onClick={onConvert}
                >
                  JSON으로 저장
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {isConverting && conversionProgress && (
        <section className="mt-4 rounded-app border border-app-info-border bg-app-info-bg p-5">
          <div className="flex items-center justify-between gap-4">
            <span className="page-eyebrow">
              저장 중 · {conversionProgress.processedFiles}/{conversionProgress.totalFiles}
            </span>
            <strong className="text-body text-app-info">
              {conversionProgress.percent.toFixed(1)}%
            </strong>
          </div>
          <code className="mt-2 block truncate text-small text-app-info">
            {conversionProgress.currentFile}
          </code>
          <div className="mt-3 h-2 overflow-hidden rounded-app bg-app-border">
            <div
              className="h-full rounded-app bg-app-info transition-[width]"
              style={{ width: `${conversionProgress.percent}%` }}
            />
          </div>
          <p className="section-description mt-2">
            {formatBytes(conversionProgress.processedBytes)} /{' '}
            {formatBytes(conversionProgress.totalBytes)} · {conversionProgress.processedRecords}개
            레코드
          </p>
        </section>
      )}

      {conversionResult?.status === 'success' && (
        <section className="mt-4 rounded-app border border-app-accent-border bg-app-accent-bg p-5">
          <span className="page-eyebrow">
            {conversionResult.summary.versionRegistration?.alreadySaved
              ? '이미 저장됨'
              : 'JSON 저장 완료'}
          </span>
          <div className="mt-2 flex flex-wrap items-end justify-between gap-5">
            <div>
              <h2 className="section-title text-app-accent">
                CSV {conversionResult.summary.convertedFiles}개 ·{' '}
                {conversionResult.summary.convertedRecords.toLocaleString('ko-KR')}개 레코드 완료
              </h2>
              <p className="section-description">
                입력 {formatBytes(conversionResult.summary.totalBytes)} · 제외{' '}
                {conversionResult.summary.rejectedRecords.toLocaleString('ko-KR')} · 오류{' '}
                {
                  conversionResult.summary.issues.filter(({ severity }) => severity === 'error')
                    .length
                }
              </p>
            </div>
            <small className="text-caption text-app-muted">
              대상 버전 {conversionResult.summary.targetVersion}
            </small>
          </div>
          <code className="mt-3 block overflow-hidden text-ellipsis whitespace-nowrap text-small text-app-muted">
            {conversionResult.summary.managedData?.versionDirectory ??
              conversionResult.summary.outputPath}
          </code>
          {conversionResult.summary.versionRegistration && (
            <p className="section-description mt-2">
              {conversionResult.summary.versionRegistration.environment === 'test'
                ? '테스트 서버'
                : '실제 서버'}{' '}
              · 업데이트 {conversionResult.summary.versionRegistration.releasedOn ?? '미입력'}
            </p>
          )}
          <div
            role="status"
            className="mt-3 flex items-center gap-3 border-t border-app-border pt-3 text-body"
          >
            {registration === 'pending' ? (
              'DB 등록 중…'
            ) : registration?.status === 'failed' ? (
              <>
                <span className="text-app-danger">{registration.message}</span>
                <button
                  className="action-secondary"
                  disabled={isConverting || isExportingClient}
                  onClick={onRetry}
                >
                  DB 등록 다시 시도
                </button>
              </>
            ) : registration?.status === 'skipped' ? (
              '이미 DB에 등록됨'
            ) : registration?.status === 'registered' ? (
              'DB 등록 완료'
            ) : null}
          </div>
          <details className="mt-4 text-body text-app-muted">
            <summary className="cursor-pointer font-semibold text-app-text">파일별 결과</summary>
            <div className="mt-3 max-h-72 overflow-auto rounded-app border border-app-accent-border bg-app-input">
              {conversionResult.summary.files.map((file) => (
                <div
                  className="border-b border-app-border px-3 py-2.5 last:border-b-0"
                  key={file.relativePath}
                >
                  <div className="flex justify-between gap-5">
                    <code className="truncate text-small text-app-text">{file.relativePath}</code>
                    <span className="shrink-0 text-caption">
                      {file.convertedRecords.toLocaleString('ko-KR')}개
                    </span>
                  </div>
                  <code className="mt-1 block truncate text-caption text-app-muted">
                    SHA-256 {file.sha256}
                  </code>
                </div>
              ))}
            </div>
          </details>
        </section>
      )}

      {conversionResult && conversionResult.status !== 'success' && (
        <section className="mt-4 rounded-app border border-app-danger-border bg-app-danger-bg p-5">
          <span className="page-eyebrow text-app-danger">
            {conversionResult.status === 'cancelled' ? 'CONVERSION CANCELLED' : 'CONVERSION FAILED'}
          </span>
          <ul className="mt-3 space-y-2 text-body text-app-danger">
            {conversionResult.issues.map((issue, index) => (
              <li key={`${issue.code}-${issue.file ?? ''}-${issue.row ?? 0}-${index}`}>
                [{issue.code}] {issue.message}
                {issue.file ? ` (${issue.file})` : ''}
                {issue.row !== undefined ? ` (행 ${issue.row})` : ''}
                {issue.column !== undefined ? ` (열 ${issue.column})` : ''}
                {issue.field ? ` (필드 ${issue.field})` : ''}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-4 flex items-center gap-3 rounded-app border-l-[3px] border-app-warning-border bg-app-warning-bg px-4 py-3.5">
        <span className="grid h-5 w-5 place-items-center rounded-app border border-app-warning-border font-serif text-body text-app-warning">
          i
        </span>
        <p className="m-0 text-small text-app-muted">
          <strong className="font-semibold text-app-warning">대상 버전: {targetVersion}</strong>{' '}
          폴더명의 버전을 우선 사용합니다. 원본 CSV는 변경하지 않으며 파일별 JSON 배열로 저장한 뒤
          게임 데이터를 DB에 등록합니다.
        </p>
      </div>
    </>
  )
}

const clientExportPhaseLabels: Record<ClientSkillTableExportProgress['phase'], string> = {
  loading: 'WZ·팩·문자열 불러오는 중',
  exporting: '직업 IMG 처리 중',
  writing: 'CSV 저장 중'
}

function ClientExportStatus({
  clientVersion,
  isExporting,
  progress
}: {
  clientVersion: InstalledClientVersion | null
  isExporting: boolean
  progress: ClientSkillTableExportProgress | null
}): React.JSX.Element | null {
  if (isExporting) {
    const percent =
      progress && progress.totalJobs > 0
        ? Math.round((progress.processedJobs / progress.totalJobs) * 100)
        : 0
    return (
      <div className="mt-4 w-full max-w-[420px] text-left">
        <div className="mb-1 flex justify-between text-small text-app-muted">
          <span>{progress ? clientExportPhaseLabels[progress.phase] : '추출기 시작 중'}</span>
          {progress && progress.totalJobs > 0 && (
            <span>
              {progress.processedJobs}/{progress.totalJobs}
              {progress.currentJobId ? ` · ${progress.currentJobId}` : ''}
            </span>
          )}
        </div>
        <div
          aria-label="클라이언트 데이터 추출 진행률"
          aria-valuemax={100}
          aria-valuemin={0}
          aria-valuenow={percent}
          className="h-2 overflow-hidden rounded-app bg-app-surface-hover"
          role="progressbar"
        >
          <div
            className="h-full bg-app-accent transition-[width]"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
    )
  }
  if (!clientVersion) return null
  return (
    <p className="mt-3 text-small text-app-muted" role="status">
      {clientVersion.status === 'detected'
        ? `설치된 클라이언트 ${clientVersion.server === 'test' ? '테스트 서버 ' : ''}${clientVersion.version}에서 추출합니다.`
        : `클라이언트에서 추출할 수 없습니다: ${clientVersion.reason}`}
    </p>
  )
}

/**
 * 폴더 선택으로 고른 클라이언트(2026-12-27). 버전은 그 폴더 Patcher.log에서 읽어 채우되,
 * 로그가 갱신되지 않은 클라이언트(MapleT 등)가 있어 고칠 수 있게 한다.
 */
function PickedClientExport({
  client,
  disabled,
  onExport
}: {
  client: TooltipClient
  disabled: boolean
  onExport: (version: string) => void
}): React.JSX.Element {
  const [version, setVersion] = useState(client.version ?? '')
  const validVersion = /^\d+\.\d+\.\d+$/.test(version)
  return (
    <div className="mt-5 grid w-full max-w-[650px] gap-2 border-t border-app-border pt-4 text-left">
      <p className="text-small">
        <b>{client.label}</b>
        <span className="ml-2 break-all text-app-muted">{client.wzPath}</span>
      </p>
      {client.reason && (
        <p className="text-small text-app-muted">
          Patcher.log로 버전을 읽지 못했습니다: {client.reason}
        </p>
      )}
      <div className="flex items-center gap-2">
        <label htmlFor="picked-client-version" className="text-small">
          버전
        </label>
        <input
          id="picked-client-version"
          className="rounded-app min-h-[38px] w-36 border border-app-border-strong bg-app-input px-3 tabular-nums"
          value={version}
          placeholder="1.2.192"
          disabled={disabled}
          onChange={(e) => setVersion(e.target.value.trim())}
        />
        <button
          type="button"
          className="action-primary"
          disabled={disabled || !validVersion}
          onClick={() => onExport(version)}
        >
          이 클라이언트에서 추출
        </button>
      </div>
      <p className="text-small text-app-muted">
        버전은 Patcher.log에서 읽은 값입니다. 패치 뒤 로그가 갱신되지 않은 클라이언트도 있으니 실제
        버전과 다르면 고치세요.
      </p>
    </div>
  )
}
