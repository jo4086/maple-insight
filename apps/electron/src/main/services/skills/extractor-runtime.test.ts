import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getAppPath: () => '' } }))
vi.mock('@electron-toolkit/utils', () => ({ is: { dev: false } }))

const { parseInstallLocation } = await import('./extractor-runtime')

describe('parseInstallLocation', () => {
  it('reads the install folder from reg query output', () => {
    const output = [
      '',
      'HKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Maple',
      '    InstallLocation    REG_SZ    D:\\Game\\Maple',
      ''
    ].join('\r\n')
    expect(parseInstallLocation(output)).toBe('D:\\Game\\Maple')
  })

  it('keeps spaces and Korean characters in the folder name', () => {
    expect(
      parseInstallLocation('    InstallLocation    REG_SZ    C:\\넥슨 게임\\Maple  \r\n')
    ).toBe('C:\\넥슨 게임\\Maple')
  })

  it('returns null when the value is missing', () => {
    expect(
      parseInstallLocation('ERROR: The system was unable to find the specified registry key')
    ).toBeNull()
  })
})
