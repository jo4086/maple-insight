import { BrowserWindow, shell } from 'electron'

export function isOfficialUrl(value: unknown): value is string {
  if (typeof value !== 'string' || !URL.canParse(value)) return false
  const url = new URL(value)
  return (
    url.protocol === 'https:' &&
    url.host === 'maplestory.nexon.com' &&
    !url.username &&
    !url.password
  )
}

function openExternal(value: string): void {
  if (URL.canParse(value) && new URL(value).protocol === 'https:')
    void shell.openExternal(value).catch(() => {})
}

function createOfficialWindow(parent: BrowserWindow): BrowserWindow {
  const child = new BrowserWindow({
    parent,
    width: 1280,
    height: 900,
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
  })
  const contents = child.webContents
  const guard = (event: Electron.Event, url: string): void => {
    if (isOfficialUrl(url)) return
    event.preventDefault()
    openExternal(url)
  }
  contents.on('will-navigate', guard)
  contents.on('will-redirect', (event, url, _inPlace, mainFrame) => {
    if (mainFrame) guard(event, url)
  })
  contents.setWindowOpenHandler(({ url }) => {
    if (isOfficialUrl(url)) void child.loadURL(url).catch(() => {})
    else openExternal(url)
    return { action: 'deny' }
  })
  return child
}

let officialWindow: BrowserWindow | undefined
export async function openOfficialPage(parent: BrowserWindow, url: string): Promise<void> {
  if (!isOfficialUrl(url)) throw new Error('공식 페이지 주소가 아닙니다.')
  if (!officialWindow || officialWindow.isDestroyed()) officialWindow = createOfficialWindow(parent)
  const child = officialWindow
  await child.loadURL(url)
  if (!child.isDestroyed()) {
    if (child.isMinimized()) child.restore()
    child.show()
    child.focus()
  }
}
