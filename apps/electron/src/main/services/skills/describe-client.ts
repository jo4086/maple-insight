import { stat } from 'node:fs/promises'
import { win32 } from 'node:path'

import type { TooltipClient } from '../../../shared/patch-tooltips'
import { clientLabel } from '../tooltips/tooltip-files'

import { clientRoot, windowsClientFolder } from './client-folder'
import { detectInstalledClientVersion } from './client-version'
import { pathForLocal, pathForWindows } from './extractor-runtime'

export function baseWzPath(folder: string): string {
  return win32.join(folder, 'Data', 'Base', 'Base.wz')
}

/** 클라이언트 폴더(Data/Base/Base.wz가 있는 곳)의 서버 · 버전 */
export async function describeClient(folder: string): Promise<TooltipClient> {
  // 입력한 경로(/mnt/e/…, E:\…)도 받는다. Data나 Data\Base를 골라도 클라이언트 폴더로 올린다.
  const windowsFolder =
    windowsClientFolder(folder) ?? clientRoot(await pathForWindows(folder.trim()))
  const wz = baseWzPath(windowsFolder)
  try {
    await stat(await pathForLocal(wz))
  } catch {
    throw new Error(
      '고른 폴더에서 Data\\Base\\Base.wz를 찾지 못했습니다. 클라이언트 폴더(예: D:\\Game\\MapleT)를 고르세요.'
    )
  }
  const detected = await detectInstalledClientVersion(wz)
  if (detected.status !== 'detected')
    return {
      folder: windowsFolder,
      wzPath: wz,
      server: null,
      version: null,
      label: clientLabel(null, null, windowsFolder),
      reason: detected.reason
    }
  return {
    folder: windowsFolder,
    wzPath: wz,
    server: detected.server,
    version: detected.version,
    label: clientLabel(detected.server, detected.version, windowsFolder)
  }
}
