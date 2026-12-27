/**
 * 사람이 입력한 클라이언트 경로를 클라이언트 폴더(Windows 경로)로 바꾼다(2026-12-27).
 * - WSL 경로 `/mnt/e/...`(드라이브 대소문자 무관) → `E:\...`
 * - 따옴표 · 끝의 구분자 제거, `/`는 `\`로
 * - `Data`, `Data\Base`, `Data\Base\Base.wz`까지 적었으면 클라이언트 폴더로 올린다
 * 그 밖의 Linux 경로는 null(호출하는 쪽이 wslpath로 바꾼다).
 */
export function windowsClientFolder(input: string): string | null {
  let path = input
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim()
  if (!path) return null
  const wsl = /^\/mnt\/([a-z])(?:\/(.*))?$/i.exec(path)
  if (wsl) path = `${wsl[1].toUpperCase()}:\\${wsl[2] ?? ''}`
  else if (/^[a-z]:([\\/]|$)/i.test(path)) path = path[0].toUpperCase() + path.slice(1)
  else if (!path.startsWith('\\\\')) return null
  path = path.replace(/\//g, '\\').replace(/\\{2,}/g, (m, i: number) => (i === 0 ? m : '\\'))
  return clientRoot(path.replace(/\\Base\.wz$/i, ''))
}

/** 클라이언트 폴더 아래 `Data` 또는 `Data\\Base`를 골랐으면 클라이언트 폴더로 올린다. */
export function clientRoot(folder: string): string {
  const trimmed = folder.replace(/[\\/]+$/, '')
  const match = /^(.*?)[\\/]Data(?:[\\/]Base)?$/i.exec(trimmed)
  const root = match && match[1] ? match[1] : trimmed
  return /^[A-Z]:$/i.test(root) ? root + '\\' : root
}
