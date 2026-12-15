import { useEffect, useRef } from 'react'

import type { InstalledClientVersion } from '../../../../shared/skill-images'
import type { PushNotification } from '../notifications/useNotifications'

import type { VersionContextValue } from './model'

/** 알림으로 보낼 내용. 알릴 것이 없으면 null */
export function clientVersionNotice(
  client: InstalledClientVersion,
  versions: string[],
  currentVersion: string,
  changeCurrentVersion: (version: string) => void
): PushNotification | null {
  if (client.status !== 'detected') {
    return {
      kind: 'info',
      title: '설치된 클라이언트 버전을 확인하지 못했습니다',
      message: client.reason
    }
  }
  const label = `${client.server === 'test' ? '테스트 서버 ' : ''}${client.version}`
  if (client.needsPatchCheck && client.minor !== null) {
    return {
      kind: 'warning',
      title: `${label} 마이너 패치 ${client.minor}이 적용되었습니다 (${client.patchedAt})`,
      message: '데이터 영향 확인 필요',
      action: { label: '데이터 업로드 열기', view: 'upload' }
    }
  }
  if (!versions.includes(client.version)) {
    return {
      kind: 'warning',
      title: `설치된 클라이언트 ${label}이 등록되지 않았습니다`,
      message:
        '데이터 업로드 화면에서 설치된 클라이언트의 직업·스킬 데이터를 추출해 등록할 수 있습니다.',
      action: { label: '업로드 화면 열기', view: 'upload' }
    }
  }
  if (currentVersion && currentVersion !== client.version) {
    return {
      kind: 'warning',
      title: `현재 버전 ${currentVersion} · 설치된 클라이언트 ${label}`,
      message:
        '작업 버전이 설치된 클라이언트와 다릅니다. 이미지 추출은 설치된 클라이언트를 읽으므로 버전이 섞일 수 있습니다.',
      action: {
        label: `현재 버전을 ${client.version}으로 바꾸기`,
        run: () => changeCurrentVersion(client.version)
      }
    }
  }
  return null
}

/** 앱을 켠 뒤 버전 목록과 설치 클라이언트 버전이 모두 준비되면 한 번만 비교해 알린다. */
export function useClientVersionNotice(
  version: VersionContextValue,
  client: InstalledClientVersion | null,
  pushNotification: (notification: PushNotification) => void
): void {
  const notified = useRef(false)
  const { versionStatus, versions, currentVersion, changeCurrentVersion } = version

  useEffect(() => {
    if (
      notified.current ||
      !client ||
      (versionStatus !== 'ready' && !(client.status === 'detected' && client.needsPatchCheck))
    )
      return
    notified.current = true
    const notice = clientVersionNotice(client, versions, currentVersion, changeCurrentVersion)
    if (notice) pushNotification(notice)
  }, [changeCurrentVersion, client, currentVersion, pushNotification, versionStatus, versions])
}
