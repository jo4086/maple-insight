import {
  extractStats,
  skillType,
  type SkillStatEntry,
  type StatRequest,
  type StatSheet
} from '../../shared/skill-stats'
import { combatOrdersBonus } from '../../shared/combat-orders'
import type { detailSource } from '../services/skill-groups'
import { listAttacks } from '../services/skill-attacks'

import type { MainIpcContext } from './register'

export function validateStatRequest(value: unknown): StatRequest {
  const r = value as StatRequest
  if (
    !r ||
    typeof r !== 'object' ||
    Array.isArray(r) ||
    Object.keys(r).length !== 2 ||
    typeof r.version !== 'string' ||
    !/^\d+\.\d+\.\d+$/.test(r.version) ||
    !Array.isArray(r.skillIds) ||
    !r.skillIds.length ||
    r.skillIds.length > 500 ||
    ![...r.skillIds].every(
      (id) => typeof id === 'string' && /^\d{1,10}$/.test(id) && Number(id) <= 2147483647
    )
  )
    throw new Error('잘못된 스킬 스탯 요청입니다.')
  return r
}

function entry(
  id: string,
  h: string,
  common: ReadonlyMap<string, string>,
  maxLevel: number | undefined,
  topLevel: number
): SkillStatEntry {
  if (maxLevel === undefined) return { type: '패시브', attack: false, pieces: [] }
  const bonus = combatOrdersBonus(id, maxLevel, topLevel)
  return {
    ...skillType(h, common),
    pieces: extractStats(h, common, maxLevel + bonus),
    ...(bonus ? { bonus } : {})
  }
}

export function registerSkillStatHandlers(
  context: MainIpcContext,
  details: ReturnType<typeof detailSource>
) {
  const list = 'skill-stats:list'
  context.ipcMain.handle(list, async (_, value: unknown): Promise<StatSheet> => {
    const { version, skillIds } = validateStatRequest(value)
    const index = await details(
      context.resolveManagedDataRoot(),
      version,
      context.resolveVisibleVersion
    )
    return Object.fromEntries(
      skillIds.map((id) => {
        const row = index.get(id)
        return [
          id,
          entry(
            id,
            row?.h?.h ?? '',
            new Map(row?.common.map((c) => [c.name, c.value])),
            row?.maxLevel,
            Math.max(0, ...(row?.levels.map((l) => l.level) ?? []))
          )
        ]
      })
    )
  })
  const attacks = 'skill-attacks:list'
  context.ipcMain.handle(attacks, (_, value: unknown) => {
    const { version, skillIds } = validateStatRequest(value)
    return listAttacks(
      details,
      skillIds,
      context.resolveManagedDataRoot(),
      version,
      context.resolveVisibleVersion
    )
  })
  return [list, attacks]
}
