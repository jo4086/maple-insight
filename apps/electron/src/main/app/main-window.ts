import { join } from 'node:path'

import { is } from '@electron-toolkit/utils'
import { shell, BrowserWindow } from 'electron'

import icon from '../../../resources/icon.png?asset'
import type { ScreenshotCaptureEvent, ScreenshotCaptureResult } from '../../shared/screenshot'

export interface MainWindowOptions {
  captureScreenshot(window: BrowserWindow): Promise<ScreenshotCaptureResult>
  screenshotCapturedChannel: string
}

export function createMainWindow(options: MainWindowOptions): BrowserWindow {
  const mainWindow = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1080,
    minHeight: 700,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  const contents = mainWindow.webContents
  let jobEditorCloseGuard = false
  let jobEditorCloseRequested = false
  contents.ipc.handle('job-editor:set-close-guard', (event, enabled: unknown) => {
    if (event.senderFrame !== contents.mainFrame || typeof enabled !== 'boolean')
      throw new Error('Invalid job editor close guard request')
    jobEditorCloseGuard = enabled
  })
  contents.ipc.handle('job-editor:confirm-close', (event) => {
    if (event.senderFrame !== contents.mainFrame || !jobEditorCloseRequested)
      throw new Error('Invalid job editor close request')
    jobEditorCloseRequested = false
    jobEditorCloseGuard = false
    mainWindow.close()
  })
  const resetCloseGuard = (): void => {
    jobEditorCloseRequested = false
    jobEditorCloseGuard = false
  }
  contents.on('did-start-navigation', (details) => {
    if (details.isMainFrame && !details.isSameDocument) resetCloseGuard()
  })
  contents.on('render-process-gone', resetCloseGuard)
  mainWindow.on('close', (event) => {
    if (!jobEditorCloseGuard) return
    event.preventDefault()
    jobEditorCloseRequested = true
    contents.send('job-editor:request-close')
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    void shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // 보기 조작(API 문서 확대 · 전체 화면). iframe(다른 사이트) 안에서 눌러도 받도록 여기서 화면으로 넘긴다.
  // 받은 화면이 쓸지 정한다(다른 화면은 듣지 않는다).
  mainWindow.webContents.on('zoom-changed', (_event, direction) => {
    mainWindow.webContents.send('view:zoom', direction)
  })
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.isAutoRepeat) return
    if (input.key === 'Escape') mainWindow.webContents.send('view:escape')
    else if (input.shift && (input.control || input.meta) && input.key.toLowerCase() === 'f') {
      event.preventDefault()
      mainWindow.webContents.send('view:fullscreen')
    } else if ((input.control || input.meta) && input.key === '0')
      mainWindow.webContents.send('view:zoom-reset')
  })

  mainWindow.webContents.on('before-input-event', (event, input) => {
    const isScreenshotShortcut =
      input.type === 'keyDown' &&
      input.shift &&
      (input.control || input.meta) &&
      input.key.toLowerCase() === 's'

    if (!isScreenshotShortcut || input.isAutoRepeat) return

    event.preventDefault()
    void options
      .captureScreenshot(mainWindow)
      .then((result) => {
        const payload: ScreenshotCaptureEvent = { status: 'success', result }
        mainWindow.webContents.send(options.screenshotCapturedChannel, payload)
      })
      .catch((error: unknown) => {
        const payload: ScreenshotCaptureEvent = {
          status: 'failed',
          message: error instanceof Error ? error.message : String(error)
        }
        mainWindow.webContents.send(options.screenshotCapturedChannel, payload)
      })
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    void mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return mainWindow
}

export function focusMainWindow(): void {
  const window = BrowserWindow.getAllWindows()[0]
  if (!window) return
  if (window.isMinimized()) window.restore()
  window.focus()
}

export function hasMainWindow(): boolean {
  return BrowserWindow.getAllWindows().length > 0
}
