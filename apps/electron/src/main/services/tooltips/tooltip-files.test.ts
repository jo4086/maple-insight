import { describe, expect, it } from 'vitest'

import {
  clientLabel,
  clientRoot,
  isValidResultName,
  parseProgressLine,
  parseTooltipImage
} from './tooltip-files'

describe('patch tooltips', () => {
  it('reads image file names from the tool output', () => {
    expect(parseTooltipImage('스킬_400051334[아델]_변경.png')).toEqual({
      file: '스킬_400051334[아델]_변경.png',
      skillId: '400051334',
      job: '아델',
      kind: 'changed'
    })
    expect(parseTooltipImage('스킬_80001_추가.png')?.kind).toBe('added')
    expect(parseTooltipImage('스킬_80001_삭제.png')?.job).toBeNull()
    expect(parseTooltipImage('index.html')).toBeNull()
    expect(parseTooltipImage('../스킬_1_변경.png')).toBeNull()
  })

  it('turns tool lines into progress', () => {
    expect(parseProgressLine('STATE 850/850 스킬: 500061080')).toEqual({
      phase: 'compare',
      message: '850/850 스킬: 500061080',
      done: 850,
      total: 850
    })
    expect(parseProgressLine('STATE Skill 비교 중...')).toEqual({
      phase: 'compare',
      message: 'Skill 비교 중...'
    })
    expect(parseProgressLine('SUMMARY changed=1')).toBeNull()
  })

  it('names results from detected versions', () => {
    expect(clientLabel('test', '1.2.192', 'E:\\A\\1.2.192')).toBe('KMST-1.2.192')
    expect(clientLabel(null, null, 'D:\\Game\\MapleT\\')).toBe('MapleT')
    expect(clientLabel('live', '1.2.422', 'D:\\Game\\Maple')).toBe('KMS-1.2.422')
  })

  it('rejects result names that leave the output folder', () => {
    expect(isValidResultName('KMST-1.2.192_vs_KMST-1.2.193')).toBe(true)
    for (const bad of ['..', '../x', 'a\\b', 'C:x', '', ' a', '.hidden'])
      expect(isValidResultName(bad)).toBe(false)
  })

  it('moves Data or Data\\Base up to the client folder', () => {
    expect(clientRoot('D:\\Game\\MapleT')).toBe('D:\\Game\\MapleT')
    expect(clientRoot('D:\\Game\\MapleT\\')).toBe('D:\\Game\\MapleT')
    expect(clientRoot('D:\\Game\\MapleT\\Data')).toBe('D:\\Game\\MapleT')
    expect(clientRoot('D:\\Game\\MapleT\\Data\\Base')).toBe('D:\\Game\\MapleT')
    expect(clientRoot('E:\\MapleArchive\\KMST\\1.2.192\\data\\base')).toBe(
      'E:\\MapleArchive\\KMST\\1.2.192'
    )
  })
})
