import { ChevronDown, ChevronUp } from 'lucide-react'
import { useEffect, useState } from 'react'

import { newJobsFromComparison, olderVersions, type NewJobNotice } from '../job-model'

export function JobNotices({
  version,
  versions
}: {
  version: string
  versions: string[]
}): React.JSX.Element | null {
  const [notices, setNotices] = useState<NewJobNotice[]>([])
  const [noticeError, setNoticeError] = useState('')
  const [noticeOpen, setNoticeOpen] = useState(false)
  const [noticeVersion, setNoticeVersion] = useState('')
  const [expandedNoticeJob, setExpandedNoticeJob] = useState('')
  useEffect(() => {
    let active = true
    setNotices([])
    setNoticeError('')
    setNoticeOpen(false)
    setExpandedNoticeJob('')
    const candidates = version ? olderVersions(version, versions) : []
    void Promise.allSettled(
      candidates.map(async (baseVersion): Promise<NewJobNotice | null> => {
        const comparison = await window.api.openRawDataDiff({
          baseVersion,
          compareVersion: version,
          filename: 'ms_job.json'
        })
        const jobs = newJobsFromComparison(comparison)
        return jobs.length ? { baseVersion, jobs } : null
      })
    ).then((results) => {
      if (!active) return
      const next = results.flatMap((result) =>
        result.status === 'fulfilled' && result.value ? [result.value] : []
      )
      const failures = results.filter((result) => result.status === 'rejected').length
      setNotices(next)
      setNoticeError(
        failures
          ? `새 직업 알림 ${failures}개 버전을 불러오지 못했습니다. 다시 진입해 재시도하세요.`
          : ''
      )
      setNoticeVersion((current) =>
        next.some((notice) => notice.baseVersion === current) ? current : next[0]?.baseVersion || ''
      )
    })
    return () => {
      active = false
    }
  }, [version, versions])
  const activeNotice = notices.find((notice) => notice.baseVersion === noticeVersion)
  if (!notices.length && !noticeError) return null
  return (
    <section className="my-3 max-w-[360px] overflow-hidden rounded-app border border-app-info-border bg-app-surface">
      <button
        aria-expanded={noticeOpen}
        className="flex w-full items-center gap-3 border-0 bg-app-info-bg px-4 py-3 text-left text-small font-semibold text-app-info"
        type="button"
        onClick={() => setNoticeOpen((open) => !open)}
      >
        <span className="h-2 w-2 rounded-full bg-app-info" />새 직업 알림 (
        {notices.reduce((count, notice) => count + notice.jobs.length, 0)}개)
        {noticeOpen ? (
          <ChevronUp aria-hidden="true" className="ml-auto" size={16} strokeWidth={1.75} />
        ) : (
          <ChevronDown aria-hidden="true" className="ml-auto" size={16} strokeWidth={1.75} />
        )}
      </button>
      {noticeOpen && (
        <div>
          {noticeError && (
            <p
              className="m-2 rounded-app bg-app-warning-bg p-2 text-small text-app-warning"
              role="alert"
            >
              {noticeError}
            </p>
          )}
          <div className="flex gap-1 overflow-x-auto border-b border-app-border p-2">
            {notices.map((notice) => (
              <button
                className={`shrink-0 rounded-app px-2 py-1 text-micro ${noticeVersion === notice.baseVersion ? 'bg-app-accent-bg text-app-accent' : 'text-app-muted'}`}
                key={notice.baseVersion}
                type="button"
                onClick={() => setNoticeVersion(notice.baseVersion)}
              >
                {notice.baseVersion} → {version}
              </button>
            ))}
          </div>
          <div className="max-h-64 overflow-y-auto p-2">
            {activeNotice?.jobs.map((job) => (
              <div className="border-b border-app-border last:border-0" key={job.jobId}>
                <button
                  className="flex w-full items-center px-2 py-2 text-left text-small"
                  type="button"
                  onClick={() => setExpandedNoticeJob((id) => (id === job.jobId ? '' : job.jobId))}
                >
                  <strong>{job.jobName}</strong>
                  <span className="ml-auto font-mono text-app-muted">{job.jobId}</span>
                </button>
                {expandedNoticeJob === job.jobId && (
                  <div className="mb-2 rounded-app bg-app-surface-2 p-2 text-small text-app-muted">
                    <p className="m-0">기준 버전에 없던 신규 직업입니다.</p>
                    <p className="mt-2 mb-0 font-semibold text-app-warning">
                      아직 DB에 없는 직업은 편집 작업본에 저장할 수 없습니다.
                    </p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
