import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { listAttacks } from './skill-attacks'
import { detailSource } from './skill-groups'

it('딜레이 파일 없이 읽고 파일이 생기면 모든 액션과 키다운을 읽는다', async () => {
  const root = await mkdtemp(join(tmpdir(), 'attack-'))
  const version = '1.2.422'
  const dir = join(root, 'production', version, 'json')
  await mkdir(dir, { recursive: true })
  const write = (name: string, rows: unknown[]) =>
    writeFile(join(dir, name + '.json'), JSON.stringify(rows))
  await write('ms_skill', [{ skillID: '1', maxLevel: '1' }, { skillID: '2' }])
  await write('ms_skillH', [{ skillID: '1', h: '#damage% 데미지로 2번' }])
  await write('ms_skillCommon', [{ skillID: '1', commonName: 'damage', commonValue: '100' }])
  await write('ms_skillLevel', [])
  const details = detailSource()
  const read = () =>
    listAttacks(details, ['1', '2'], root, version, async () => ({
      version,
      environment: 'production'
    }))
  const data = await read()
  expect(data['1'].formulas.damage).toBe('100')
  expect(data['1'].action).toBeUndefined()
  const action = {
    skillID: '1',
    actions: [
      { name: 'a', delay: 450 },
      { name: 'b', delay: 660 }
    ],
    keyDown: true,
    timing: { ballDelay: 60 }
  }
  await write('skill-actions', [action])
  const updated = await read()
  expect(updated['1'].action).toEqual(action)
  expect(updated['2'].action).toBeUndefined()
})
