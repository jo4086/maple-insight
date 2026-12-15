import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'

import type { RawDataRecord } from '../../../../shared/raw-data-diff'
import { pageSize, type PreviewPage } from '../../../../shared/raw-data-preview'
import { VersionSelect } from '../../components/ui/VersionSelect'

import { CompareContext } from './CompareContext'
import { CompareGrid } from './CompareGrid'
import { PreviewCard } from './CompareResult'
import { getCompareErrorMessage } from './CompareResultModel'
import { ResultToolbar } from './ResultToolbar'

type Props = { versions: string[]; currentVersion: string }

export function VersionPreviewView({ versions, currentVersion }: Props): React.JSX.Element {
  const [params, setParams] = useSearchParams()
  const requested = params.get('version') || ''
  const version = versions.includes(requested) ? requested : currentVersion || versions[0] || ''
  const [listing, setListing] = useState<{ version: string; files: string[]; error?: string }>()
  useEffect(() => {
    if (!version) return
    let active = true
    void window.api.listPreviewFiles({ version }).then(
      (files) => {
        if (active) setListing({ version, files })
      },
      (error) => {
        if (active) setListing({ version, files: [], error: getCompareErrorMessage(error) })
      }
    )
    return () => {
      active = false
    }
  }, [version])
  const list = listing?.version === version ? listing : undefined
  const files = list?.files ?? []
  const wanted = params.get('file') || 'ms_job.json'
  const file = files.includes(wanted)
    ? wanted
    : files.includes('ms_job.json')
      ? 'ms_job.json'
      : files[0] || ''
  useEffect(() => {
    if (file && (requested !== version || params.get('file') !== file))
      setParams({ version, file }, { replace: true })
  }, [file, params, requested, setParams, version])
  return (
    <CompareGrid>
      <aside className="flex min-w-0 flex-col gap-5 p-4 xl:h-full xl:min-h-0 xl:overflow-y-auto">
        <h1 className="section-title">미리보기</h1>
        <VersionSelect
          label="버전 선택"
          versions={versions}
          value={version}
          onChange={(value) => setParams({ version: value, file: file || 'ms_job.json' })}
        />
        <div className="border-t border-app-border pt-5">
          <VersionSelect
            label="파일 선택"
            emptyLabel={version && !list ? '목록 불러오는 중' : '파일 없음'}
            versions={files}
            value={file}
            onChange={(value) => setParams({ version, file: value })}
          />
        </div>
      </aside>
      <PreviewBody
        key={JSON.stringify([version, file])}
        version={version}
        current={version === currentVersion}
        filename={file}
        message={
          !version
            ? '저장된 버전이 없습니다.'
            : (list?.error ?? (list ? 'JSON 파일이 없습니다.' : '파일 목록을 불러오는 중입니다.'))
        }
      />
    </CompareGrid>
  )
}

function PreviewBody({
  version,
  current,
  filename,
  message
}: {
  version: string
  current: boolean
  filename: string
  message: string
}): React.JSX.Element {
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const request = useMemo(
    () => ({ version, filename, query, page, pageSize }),
    [version, filename, query, page]
  )
  const [state, setState] = useState<{
    request: typeof request
    result?: PreviewPage
    error?: string
  }>()
  useEffect(() => {
    if (!filename) return
    let active = true
    void window.api.readPreview(request).then(
      (result) => {
        if (active) setState({ request, result })
      },
      (error) => {
        if (active) setState({ request, error: getCompareErrorMessage(error) })
      }
    )
    return () => {
      active = false
    }
  }, [request, filename])
  const response = state?.request === request ? state : undefined
  const result = response?.result
  const total = result?.total ?? state?.result?.total ?? 0
  const context = useMemo(() => ({ baseVersion: version, compareVersion: version }), [version])
  const items = useMemo(
    () =>
      result?.items
        .filter(
          (row): row is RawDataRecord => !!row && typeof row === 'object' && !Array.isArray(row)
        )
        .map((record) => ({ kind: 'preview' as const, record })) ?? [],
    [result]
  )
  return (
    <CompareContext result={result ? context : null} items={items} current={current}>
      <section className="flex min-h-[420px] min-w-0 flex-col overflow-hidden border-x border-app-border bg-app-surface xl:h-full xl:min-h-0">
        <ResultToolbar
          query={query}
          onQuery={setQuery}
          currentPage={result?.page ?? page}
          total={total}
          totalPages={Math.max(1, Math.ceil(total / pageSize))}
          onPage={setPage}
          placeholder="식별자, 이름 또는 값 검색"
        />
        <div
          key={page}
          className="min-h-0 flex-1 overflow-y-auto p-4"
          aria-busy={!!filename && !response}
        >
          {response?.error ? (
            <p role="alert" className="text-app-danger">
              {response.error}
            </p>
          ) : !result?.items.length ? (
            <p role="status" className="py-6 text-center text-small text-app-muted">
              {!filename
                ? message
                : !result
                  ? '파일을 불러오는 중입니다.'
                  : '표시할 레코드가 없습니다.'}
            </p>
          ) : (
            <div className="grid min-w-0 gap-3">
              {result.items.map((value, index) => (
                <PreviewCard key={index} value={value} />
              ))}
            </div>
          )}
        </div>
      </section>
    </CompareContext>
  )
}
