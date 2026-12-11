import { RefreshCw } from 'lucide-react'

import type { Wcr2UpdateProgress } from '../../../../shared/wcr2'

import { type useWcr2, versionLabel } from './useWcr2'

const phaseLabels: Record<Wcr2UpdateProgress['phase'], string> = {
  downloading: 'zip 내려받는 중',
  extracting: 'zip 푸는 중',
  building: '새 DLL로 추출기 시험 빌드 중',
  verifying: '새 추출기와 이전 추출기 결과 비교 중',
  installing: '위컴알 폴더에 설치 중',
  activating: '추출기 사용 버전 전환 중'
}
const phaseOrder = Object.keys(phaseLabels) as Wcr2UpdateProgress['phase'][]

function formatMegabytes(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`
}

/** 업로드 화면 위쪽의 위컴알(추출기 DLL 출처) 상태와 업데이트 버튼 */
export function Wcr2Panel({
  status,
  checkError,
  isUpdating,
  progress,
  result,
  updateError,
  refresh,
  update
}: ReturnType<typeof useWcr2>): React.JSX.Element {
  const latest = status?.latest ?? null
  const updateAvailable = Boolean(
    status && (status.extractorUpdateAvailable || status.installUpdateAvailable)
  )
  const percent = progress
    ? progress.phase === 'downloading' && progress.totalBytes > 0
      ? Math.round((progress.receivedBytes / progress.totalBytes) * 100)
      : Math.round(((phaseOrder.indexOf(progress.phase) + 0.5) / phaseOrder.length) * 100)
    : 0

  return (
    <section
      aria-label="위컴알 버전"
      className={`mb-4 rounded-[9px] border p-4 ${updateAvailable ? 'border-app-warning-border bg-app-warning-bg' : 'border-app-border bg-app-surface'}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="page-eyebrow">WZCOMPARER R2</span>
          <p className="mt-1 mb-0 text-small text-app-text">
            {latest
              ? updateAvailable
                ? `새 버전 ${latest.tag}이 배포되었습니다.`
                : `최신 버전(${latest.tag})을 쓰고 있습니다.`
              : status?.releaseError
                ? `최신 릴리스를 확인하지 못했습니다: ${status.releaseError}`
                : checkError || '위컴알 릴리스를 확인하는 중…'}
          </p>
          {status && (
            <p className="mt-1 mb-0 text-caption text-app-muted">
              설치 {versionLabel(status.installedVersion)} ({status.installDir}) · 추출기{' '}
              {versionLabel(status.extractorVersion)}
              {status.extractorBuildStale && (
                <span className="text-app-warning">
                  {' · '}추출기 빌드가 소스보다 오래됨(다음 추출 때 다시 빌드, WSL에서는 몇 분 걸림)
                </span>
              )}
              {latest && (
                <>
                  {' · '}
                  <a className="text-app-accent" href={latest.url} rel="noreferrer" target="_blank">
                    릴리스 노트
                  </a>
                </>
              )}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <button
            aria-label="위컴알 릴리스 다시 확인"
            className="grid h-9 w-9 place-items-center rounded-lg border border-app-border-strong bg-app-input text-app-muted hover:border-app-accent hover:text-app-text disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isUpdating}
            title="다시 확인"
            type="button"
            onClick={() => void refresh(true)}
          >
            <RefreshCw size={15} strokeWidth={1.75} />
          </button>
          {status?.updateSupported && (
            <button
              className="h-9 rounded-lg border border-app-warning-border bg-app-warning-bg px-4 text-body font-bold text-app-warning hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={!updateAvailable || isUpdating}
              type="button"
              onClick={() => void update()}
            >
              {isUpdating ? '업데이트 중…' : '위컴알 업데이트'}
            </button>
          )}
        </div>
      </div>

      {isUpdating && (
        <div className="mt-3">
          <div className="mb-1 flex justify-between text-small text-app-muted">
            <span>{progress ? phaseLabels[progress.phase] : '업데이트 준비 중'}</span>
            {progress?.phase === 'downloading' && (
              <span>
                {formatMegabytes(progress.receivedBytes)} / {formatMegabytes(progress.totalBytes)}
              </span>
            )}
          </div>
          <div
            aria-label="위컴알 업데이트 진행률"
            aria-valuemax={100}
            aria-valuemin={0}
            aria-valuenow={percent}
            className="h-2 overflow-hidden rounded-full bg-app-surface-hover"
            role="progressbar"
          >
            <div
              className="h-full bg-app-warning transition-[width]"
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>
      )}
      {updateError && (
        <p className="mt-3 mb-0 text-small text-app-danger" role="alert">
          업데이트 실패: {updateError}
        </p>
      )}
      {result && !isUpdating && (
        <div className="mt-3 text-small text-app-muted" role="status">
          <p className="m-0">
            {result.tag} 설치 완료 · 직업 {result.summary.jobs} · 스킬 {result.summary.skills}
            {result.identicalToPrevious === true && ' · 이전 추출기와 CSV 결과 같음'}
            {result.identicalToPrevious === false && ' · 이전 추출기와 CSV 결과 다름'}
          </p>
          {result.notes.map((note) => (
            <p className="mt-1 mb-0" key={note}>
              {note}
            </p>
          ))}
        </div>
      )}
    </section>
  )
}
