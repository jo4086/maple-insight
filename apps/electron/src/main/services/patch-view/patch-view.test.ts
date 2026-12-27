import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it, vi } from 'vitest'

import { compareVersions, createPatchView, sharedJobName } from './patch-view'

const skill = (id: string, name: string, jobID = '112') => ({
  jobID,
  skillID: id,
  skillName: name,
  skillDesc: '',
  maxLevel: '1',
  invisible: 'False'
})

async function fixture(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'patch-view-'))
  const write = async (
    version: string,
    damage: string,
    extra: object[] = [],
    env = 'production'
  ) => {
    const dir = join(root, env, version, 'json')
    await mkdir(dir, { recursive: true })
    await writeFile(
      join(dir, 'ms_skill.json'),
      JSON.stringify([skill('1121008', '레이지 업라이징'), skill('1121009', '내부 사본'), ...extra])
    )
    await writeFile(
      join(dir, 'ms_skillLevel.json'),
      JSON.stringify([
        { skillID: '1121008', level: '1', levelDesc: `데미지 ${damage}%` },
        { skillID: '1121009', level: '1', levelDesc: damage }
      ])
    )
    await writeFile(
      join(dir, 'ms_skillCommon.json'),
      JSON.stringify([{ skillID: '1121008', commonName: 'damage', commonValue: damage }])
    )
  }
  await write('1.2.418', '100')
  await write('1.2.419', '150')
  await write('1.2.192', '100', [], 'test')
  await write('1.2.193', '120', [], 'test')
  return root
}

const notice = {
  noticeId: 812,
  title: '클라이언트 1.2.419 업데이트 안내 (스킬 조정)',
  url: 'https://x/812',
  date: '2026-11-12T10:00:00+09:00'
}
const raw = {
  title: notice.title,
  url: notice.url,
  date: notice.date,
  contents: '<p>■ 히어로</p><p>- 레이지 업라이징</p><p>· 데미지가 100%에서 150%로 증가됩니다.</p>'
}

function view(root: string, online = true) {
  const fetchDetail = vi.fn().mockResolvedValue(raw)
  const service = createPatchView({
    dataRoot: () => root,
    listNotices: async () =>
      online ? { status: 'ok', notices: [notice], fetchedAt: 1 } : { status: 'no-key' },
    fetchDetail,
    loadJobs: async () => [
      { displayName: '히어로', advancements: [{ jobId: '112' }] },
      { displayName: '팔라딘', advancements: [{ jobId: '122' }] }
    ],
    loadModules: async () => ({
      notice: await import('@maple/db/admin/notice-skills'),
      patch: await import('@maple/db/admin/skill-patch')
    })
  })
  return { service, fetchDetail }
}

describe('patch view', () => {
  it('saves the notice body once and lists patches that have notices and data', async () => {
    const root = await fixture()
    const { service, fetchDetail } = view(root)
    const listed = await service.list()
    expect(listed).toMatchObject({
      status: 'ok',
      offline: false,
      patches: [
        { environment: 'production', version: '1.2.419', previous: '1.2.418' },
        { environment: 'test', version: '1.2.193', previous: '1.2.192', notices: [] }
      ]
    })
    expect(
      JSON.parse(await readFile(join(root, 'notices', '812.json'), 'utf8')).contents
    ).toContain('레이지')
    // 오프라인이어도 저장한 공지로 목록을 만든다
    const offline = await view(root, false).service.list()
    expect(offline).toMatchObject({
      status: 'ok',
      offline: true,
      patches: [{ version: '1.2.419' }, { version: '1.2.193' }]
    })
    expect(fetchDetail).toHaveBeenCalledTimes(1)
  })

  it('groups notice skills by job and keeps data-only changes apart', async () => {
    const { service } = view(await fixture())
    const result = await service.detail('1.2.419')
    if (result.status !== 'ok') throw new Error(result.message)
    const { jobs, unannounced, quietJobs } = result.detail
    expect(jobs.map((j) => j.job)).toEqual(['히어로'])
    expect(jobs[0].skills[0]).toMatchObject({
      skillId: '1121008',
      status: 'confirmed',
      parts: ['level', 'common']
    })
    expect(jobs[0].skills[0].notes[0].changes[0].numbers).toEqual([{ from: '100', to: '150' }])
    expect(unannounced.map((s) => s.skillId)).toEqual(['1121009'])
    expect(quietJobs).toEqual(['팔라딘'])
    expect((await service.detail('1.2.400')).status).toBe('error')
  })

  it('groups test-server data changes by job without notices', async () => {
    const { service } = view(await fixture())
    const result = await service.detail('1.2.193')
    if (result.status !== 'ok') throw new Error(result.message)
    const { environment, jobs, unannounced, unmatched, quietJobs } = result.detail
    expect(environment).toBe('test')
    expect(jobs).toHaveLength(1)
    expect(jobs[0].job).toBe('히어로')
    expect(jobs[0].skills.map((s) => [s.skillId, s.status])).toEqual([
      ['1121008', 'unannounced'],
      ['1121009', 'unannounced']
    ])
    expect(unannounced).toEqual([])
    expect(unmatched).toEqual([])
    expect(quietJobs).toEqual(['팔라딘'])
  })

  it('orders versions and names shared core jobs', () => {
    expect(['1.2.42', '1.2.419', '1.2.9'].sort(compareVersions)).toEqual([
      '1.2.9',
      '1.2.42',
      '1.2.419'
    ])
    expect([sharedJobName('40001'), sharedJobName('50000'), sharedJobName('112')]).toEqual([
      '5차 공용',
      '6차 공용',
      null
    ])
  })
})
