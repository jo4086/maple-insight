import type { ActionData, AttackSource } from '../../shared/skill-attack'
import { combatOrdersBonus } from '../../shared/combat-orders'
import { cachedSource, type detailSource } from './skill-groups'

const actions = cachedSource(
  ['skill-actions'],
  ([rows]) => new Map(rows.map((row) => [String(row.skillID), row as unknown as ActionData]))
)

export async function listAttacks(
  details: ReturnType<typeof detailSource>,
  skillIds: string[],
  ...args: Parameters<typeof actions>
): Promise<Record<string, AttackSource>> {
  const [index, timing] = await Promise.all([
    details(...args),
    actions(...args).catch((error: unknown) => {
      if (error instanceof Error && error.message.startsWith('Missing input:')) return undefined
      throw error
    })
  ])
  return Object.fromEntries(
    skillIds.flatMap((id) => {
      const row = index.get(id)
      if (!row) return []
      const bonus = combatOrdersBonus(
        id,
        row.maxLevel,
        Math.max(0, ...row.levels.map((l) => l.level))
      )
      return [
        [
          id,
          {
            h: row.h?.h || row.levels.find((l) => l.level === row.maxLevel)?.desc || '',
            formulas: Object.fromEntries(row.common.map((c) => [c.name, c.value])),
            action: timing?.get(id),
            ...(bonus ? { bonus } : {})
          }
        ]
      ]
    })
  )
}
