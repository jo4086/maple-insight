import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'

const appDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outputDirectory = path.resolve(appDirectory, '../../screenshots/playwright/electron')
// 다른 개발 서버가 5173을 쓰고 있으면 VERIFY_RENDERER_PORT로 바꿔 실행한다.
const port = Number(process.env.VERIFY_RENDERER_PORT ?? 5173)
const url = `http://localhost:${port}`

function startRenderer() {
  const script = `
    import { resolveConfig } from 'electron-vite'
    import { createServer } from 'vite'
    const loaded = await resolveConfig({}, 'serve', 'development')
    const server = await createServer({
      ...loaded.config.renderer,
      server: { ...loaded.config.renderer.server, port: ${port}, strictPort: true }
    })
    await server.listen()
  `
  const child = spawn('node', ['--input-type=module', '--eval', script], {
    cwd: appDirectory,
    stdio: ['ignore', 'pipe', 'pipe']
  })
  let output = ''
  child.stdout.on('data', (chunk) => (output += chunk))
  child.stderr.on('data', (chunk) => (output += chunk))
  return { child, output: () => output }
}

async function waitForRenderer(server) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (server.child.exitCode !== null) throw new Error(server.output())
    try {
      if ((await fetch(url)).ok) return
    } catch {
      // The renderer is starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error(`Renderer did not start: ${server.output()}`)
}

async function installMock(context) {
  await context.addInitScript(() => {
    // 지난번에 1.2.419를 골라 둔 상태. 설치된 클라이언트는 1.2.421이다.
    localStorage.setItem('maple-insight-current-version', '1.2.419')
    const noop = () => () => undefined
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
    let progressListener = null
    let updated = false
    const latest = {
      tag: 'm26121000',
      publishedAt: '2026-12-10T00:00:00Z',
      url: 'https://github.com/seotbeo/WzComparerR2/releases/tag/m26121000',
      assetName: 'WCR2_seotbeo_m26121000.zip',
      assetUrl: 'https://example.invalid/WCR2_seotbeo_m26121000.zip',
      assetSize: 47_000_000,
      assetDigest: null
    }
    window.__updateCalls = 0
    window.api = {
      listRegisteredDataVersions: async () =>
        ['1.2.421', '1.2.419'].map((version) => ({
          version,
          environment: 'production',
          status: 'ready',
          releasedOn: null,
          createdAt: '2026-12-09T00:00:00Z'
        })),
      listDataVersions: async () => ['1.2.421', '1.2.419'],
      getInstalledClientVersion: async () => ({
        status: 'detected',
        server: 'live',
        version: '1.2.421',
        loggedAt: '2026-11-24T12:31:00.000Z'
      }),
      getWcr2Status: async () => ({
        latest,
        releaseError: null,
        extractorVersion: updated ? 'm26121000' : 'm26111600',
        installDir: 'D:\\DownloadFiles\\WzComparerR2',
        installedVersion: updated ? 'm26121000' : 'm26111600',
        extractorUpdateAvailable: !updated,
        installUpdateAvailable: !updated,
        updateSupported: true
      }),
      updateWcr2: async () => {
        window.__updateCalls += 1
        const base = { tag: 'm26121000', totalBytes: 47_000_000 }
        progressListener?.({ ...base, phase: 'downloading', receivedBytes: 23_500_000 })
        await wait(600)
        progressListener?.({ ...base, phase: 'verifying', receivedBytes: 0 })
        await wait(600)
        updated = true
        return {
          tag: 'm26121000',
          installed: true,
          activated: true,
          identicalToPrevious: true,
          summary: { jobs: 341, skills: 11385, levels: 174364 },
          previousSummary: { jobs: 341, skills: 11385, levels: 174364 },
          notes: ['추출기 사용 버전을 m26111600 → m26121000로 바꿨습니다. lib/ACTIVE를 커밋하세요.']
        }
      },
      onWcr2UpdateProgress: (listener) => {
        progressListener = listener
        return () => {
          progressListener = null
        }
      },
      onClientSkillTableExportProgress: noop,
      onDataDirectoryConversionProgress: noop,
      onDataValidationProgress: noop,
      onScreenshotCaptured: noop,
      openRawDataDiff: async () => null,
      captureScreenshot: async () => ({ path: '/mock.png', capturedAt: '' })
    }
  })
}

async function main() {
  const server = startRenderer()
  let browser
  try {
    await waitForRenderer(server)
    await mkdir(outputDirectory, { recursive: true })
    browser = await chromium.launch({ headless: true })
    const context = await browser.newContext({ viewport: { width: 1480, height: 920 } })
    await installMock(context)
    const page = await context.newPage()
    await page.goto(url)

    // 앱을 켜면 위컴알 릴리스와 설치 클라이언트 버전을 확인하고 알림을 띄운다.
    await page.getByRole('button', { name: /알림, 읽지 않음 2개/ }).click()
    await page.getByText('위컴알 m26121000 배포됨').waitFor()
    await page.getByText('현재 버전 1.2.419 · 설치된 클라이언트 1.2.421').waitFor()
    await page.screenshot({ path: path.join(outputDirectory, 'wcr2-update-notification.png') })
    await page.getByRole('button', { name: '현재 버전을 1.2.421으로 바꾸기' }).click()
    const currentSelect = page.getByRole('combobox', { name: '현재 버전' }).first()
    if ((await currentSelect.inputValue()) !== '1.2.421')
      throw new Error(`Current version did not switch: ${await currentSelect.inputValue()}`)
    await page.getByRole('button', { name: /^알림/ }).click()
    if (await page.getByText('현재 버전 1.2.419 · 설치된 클라이언트 1.2.421').count())
      throw new Error('Version notice stayed after its action ran')
    await page.getByRole('button', { name: '업데이트 화면 열기' }).click()

    const panel = page.getByRole('region', { name: '위컴알 버전' })
    await panel.getByText('새 버전 m26121000이 배포되었습니다.').waitFor()
    await panel.getByText(/설치 m26111600 .* 추출기 m26111600/).waitFor()

    await panel.getByRole('button', { name: '위컴알 업데이트' }).click()
    await panel.getByText('zip 내려받는 중').waitFor()
    const progressbar = panel.getByRole('progressbar', { name: '위컴알 업데이트 진행률' })
    if ((await progressbar.getAttribute('aria-valuenow')) !== '50')
      throw new Error('Download progress did not reach 50%')
    await page.screenshot({ path: path.join(outputDirectory, 'wcr2-update-progress.png') })

    await panel.getByText('최신 버전(m26121000)을 쓰고 있습니다.').waitFor()
    await panel.getByText(/m26121000 설치 완료 .* 이전 추출기와 CSV 결과 같음/).waitFor()
    await panel.getByText(/lib\/ACTIVE를 커밋하세요/).waitFor()
    if (!(await panel.getByRole('button', { name: '위컴알 업데이트' }).isDisabled()))
      throw new Error('Update button stayed enabled after updating')
    if ((await page.evaluate(() => window.__updateCalls)) !== 1)
      throw new Error('Update was not called exactly once')
    await page.screenshot({ path: path.join(outputDirectory, 'wcr2-update-done.png') })
    console.log(
      'verified startup notifications (wcr2, client version), update progress, and result'
    )
  } finally {
    await browser?.close()
    server.child.kill()
  }
}

await main()
