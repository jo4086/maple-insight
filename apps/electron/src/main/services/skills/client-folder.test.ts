import { describe, expect, it } from 'vitest'

import { clientRoot, windowsClientFolder } from './client-folder'

describe('client folder input', () => {
  it('turns WSL, Windows and deep paths into the client folder', () => {
    expect(windowsClientFolder('/mnt/E/MapleArchive/KMST/1.2.192')).toBe(
      'E:\\MapleArchive\\KMST\\1.2.192'
    )
    expect(windowsClientFolder('/mnt/d/Game/MapleT/')).toBe('D:\\Game\\MapleT')
    expect(windowsClientFolder('"D:\\Game\\MapleT\\Data\\Base\\Base.wz"')).toBe('D:\\Game\\MapleT')
    expect(windowsClientFolder('d:/Game/MapleT/Data')).toBe('D:\\Game\\MapleT')
    expect(windowsClientFolder('E:\\MapleArchive\\KMST\\1.2.192\\data\\base')).toBe(
      'E:\\MapleArchive\\KMST\\1.2.192'
    )
    expect(windowsClientFolder('\\\\server\\share\\Maple')).toBe('\\\\server\\share\\Maple')
  })

  it('leaves other Linux paths and empty input to the caller', () => {
    expect(windowsClientFolder('/home/rice/maple')).toBeNull()
    expect(windowsClientFolder('  ')).toBeNull()
    expect(clientRoot('E:\\Data')).toBe('E:\\')
  })
})
