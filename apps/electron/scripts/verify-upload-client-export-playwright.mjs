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
    const noop = () => () => undefined
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
    let exportProgressListener = null
    const files = [
      'ms_job',
      'ms_skill',
      'ms_skillLevel',
      'ms_skillCommon',
      'ms_skillPVPCommon',
      'ms_skillH'
    ]
    window.__exportCalls = 0
    window.api = {
      listRegisteredDataVersions: async () => [
        {
          version: '1.2.419',
          environment: 'production',
          status: 'ready',
          releasedOn: null,
          createdAt: '2026-11-14T00:00:00Z'
        }
      ],
      listDataVersions: async () => ['1.2.419'],
      getInstalledClientVersion: async () => ({
        status: 'detected',
        server: 'live',
        version: '1.2.421',
        loggedAt: '2026-11-24T12:31:00.000Z'
      }),
      exportClientSkillTables: async () => {
        window.__exportCalls += 1
        const base = { version: '1.2.421', currentJobId: null }
        exportProgressListener?.({ ...base, phase: 'loading', processedJobs: 0, totalJobs: 0 })
        await wait(300)
        exportProgressListener?.({
          ...base,
          phase: 'exporting',
          processedJobs: 170,
          totalJobs: 340,
          currentJobId: '3100'
        })
        await wait(1200)
        return {
          name: '1.2.421',
          path: '/tmp/maple-insight-client-export/session/1.2.421',
          size: 27_000_000,
          modifiedAt: '2026-12-09T05:00:00.000Z',
          fileCount: 6,
          files: files.map((name) => ({
            name: `${name}.csv`,
            relativePath: `${name}.csv`,
            size: 1000,
            modifiedAt: '2026-12-09T05:00:00.000Z'
          })),
          detectedVersion: '1.2.421',
          environment: 'production'
        }
      },
      onClientSkillTableExportProgress: (listener) => {
        exportProgressListener = listener
        return () => {
          exportProgressListener = null
        }
      },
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
    await page.getByRole('button', { name: '데이터 업로드' }).click()
    await page.getByText('설치된 클라이언트 1.2.421에서 추출합니다.').waitFor()

    await page.getByRole('button', { name: '설치된 클라이언트에서 추출' }).click()
    await page.getByText('직업 IMG 처리 중').waitFor()
    const progressbar = page.getByRole('progressbar', { name: '클라이언트 데이터 추출 진행률' })
    if ((await progressbar.getAttribute('aria-valuenow')) !== '50')
      throw new Error('Client export progress did not reach 50%')
    if (!(await page.getByRole('button', { name: '폴더 선택' }).isDisabled()))
      throw new Error('Folder selection stayed enabled during client export')
    await page.screenshot({ path: path.join(outputDirectory, 'upload-client-export-progress.png') })

    await page.getByRole('button', { name: 'CSV 6개 변환' }).waitFor()
    await page.getByRole('heading', { name: '1.2.421' }).waitFor()
    if (await progressbar.count()) throw new Error('Client export progress stayed visible')
    if ((await page.evaluate(() => window.__exportCalls)) !== 1)
      throw new Error('Client export was not called exactly once')
    const pageErrors = []
    page.on('pageerror', (error) => pageErrors.push(error.message))
    await page.getByRole('button', { name: '달력에서 날짜 선택' }).click()
    await page.keyboard.press('Escape')
    // 브라우저 달력은 자동화로 고를 수 없어, 달력이 고른 것과 같게 숨긴 date 입력의 값을 바꾼다.
    await page.locator('input[type="date"]').evaluate((input) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
      setter.call(input, '2026-11-19')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    for (const [label, expected] of [
      ['연도', '2026'],
      ['월', '11'],
      ['일', '19']
    ]) {
      const actual = await page.getByRole('combobox', { name: label, exact: true }).inputValue()
      if (actual !== expected) throw new Error(`Calendar did not set ${label}: ${actual}`)
    }
    if (pageErrors.length) throw new Error(`Calendar button failed: ${pageErrors.join(', ')}`)

    const convertBox = await page.getByRole('button', { name: 'CSV 6개 변환' }).boundingBox()
    const dayBox = await page.getByRole('combobox', { name: '일', exact: true }).boundingBox()
    if (Math.abs(convertBox.y - dayBox.y) > 2 || convertBox.x < dayBox.x)
      throw new Error('Convert button is not at the end of the release date row')
    await page.getByRole('combobox', { name: '일', exact: true }).scrollIntoViewIfNeeded()
    await page.screenshot({ path: path.join(outputDirectory, 'upload-client-export-done.png') })
    console.log('verified client export, calendar date, and convert button placement')
  } finally {
    await browser?.close()
    server.child.kill()
  }
}

await main()
