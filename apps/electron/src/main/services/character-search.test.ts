import { randomUUID } from 'node:crypto'
import { join } from 'node:path'

import { afterEach, expect, it, vi } from 'vitest'

import { endpoints } from '../../shared/character-search'

import { createCharacterService } from './character-search'

const files = vi.hoisted(() => new Map<string, string>())
vi.mock('node:fs/promises', () => ({
  mkdir: vi.fn(),
  lstat: () => ({ isDirectory: () => true, isFile: () => true }),
  readdir: () => Array.from(files.keys(), (path) => path.split(/[/\\]/).pop()),
  readFile: (path: string) => files.get(path),
  writeFile: (path: string, value: string) => files.set(path, value)
}))
afterEach(() => {
  vi.unstubAllEnvs()
  files.clear()
})
it('순차 호출 중 실패를 기록하고 요약과 전체 결과를 분리한다', async () => {
  const secret = randomUUID()
  vi.stubEnv('NEXON_API_KEY', secret)
  const request = vi.fn(async (url: Parameters<typeof fetch>[0]) => {
    if (String(url).includes('/id?')) return Response.json({ ocid: 'abc' })
    if (String(url).includes('/union?'))
      return Response.json({ error: { name: 'Unavailable', message: secret } }, { status: 400 })
    return Response.json({ character_level: 200, world_name: '월드', character_class: '직업' })
  })
  const wait = vi.fn(async () => {})
  const progress = vi.fn()
  const service = createCharacterService('userData', request, wait)
  const pending = service.search('테스트', progress)
  expect(await service.search('다른이', progress)).toHaveProperty('message')
  const result = await pending
  expect(request).toHaveBeenCalledTimes(36)
  expect(wait).toHaveBeenCalledTimes(35)
  expect(wait).toHaveBeenCalledWith(250)
  expect(progress).toHaveBeenLastCalledWith('35/35 user/union-champion')
  const [item] = await service.history()
  expect(item).toMatchObject({ world: '월드', job: '직업', level: 200, success: 34, failed: 1 })
  expect(item).not.toHaveProperty('responses')
  const raw = files.get(join('userData', 'character-search', item.file))!
  expect(raw.includes(secret)).toBe(false)
  const snapshot = await service.read(item.file)
  expect({ snapshot }).toEqual(result)
  expect(Object.keys(snapshot.responses)).toEqual(endpoints)
  expect(snapshot.responses['user/union']).toEqual({
    status: 400,
    error: { name: 'Unavailable', message: '[redacted]' }
  })
})
it('키 누락 및 ocid 실패 시 저장하지 않는다', async () => {
  const request = vi.fn(async () => Response.json({}, { status: 404 }))
  const service = createCharacterService('.', request)
  vi.stubEnv('NEXON_API_KEY', '')
  expect(await service.search('가', vi.fn())).toEqual({ message: 'API 키가 없습니다' })
  vi.stubEnv('NEXON_API_KEY', randomUUID())
  expect(await service.search('가', vi.fn())).toHaveProperty('message')
  expect(request).toHaveBeenCalledTimes(1)
  expect(files.size).toBe(0)
  await expect(service.read('../20260101-000000_가.json')).rejects.toThrow()
})
it('basic이 실패하면 나머지 호출을 멈추고 저장하지 않는다', async () => {
  vi.stubEnv('NEXON_API_KEY', randomUUID())
  const request = vi.fn(async (url: Parameters<typeof fetch>[0]) =>
    String(url).includes('/id?')
      ? Response.json({ ocid: 'abc' })
      : Response.json(
          { error: { name: 'OPENAPI00003', message: 'Please input valid id' } },
          { status: 400 }
        )
  )
  const service = createCharacterService('userData', request, async () => {})
  const result = await service.search('꽁꽁찌', vi.fn())
  expect(result).toEqual({
    message:
      'character/basic 조회 실패(HTTP 400 OPENAPI00003: Please input valid id). 나머지 호출을 멈췄습니다.'
  })
  expect(request).toHaveBeenCalledTimes(2) // id + basic
  expect(files.size).toBe(0)
})
it('기록 닫기는 검증한 파일만 휴지통으로 보낸다', async () => {
  const trash = vi.fn(async () => {})
  const service = createCharacterService('userData', fetch, async () => {}, trash)
  await expect(service.remove('../20260101-000000_가.json')).rejects.toThrow()
  await service.remove('20260101-000000_가.json')
  expect(trash).toHaveBeenCalledWith(
    join('userData', 'character-search', '20260101-000000_가.json')
  )
})
