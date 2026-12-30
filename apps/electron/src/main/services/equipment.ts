import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'

import type { EquipmentRow } from '../../shared/equipment-browser'
import {
  gearSlot,
  matchGear,
  type Gear,
  type GearSet,
  type EquipmentRequest,
  type EquipmentMatch
} from '../../shared/gear-tooltip'

import { cachedSource } from './skill-groups'

const source = cachedSource(['equipment', 'set-items'], ([rows, sets]) => {
  const byName = new Map<string, Gear[]>()
  const byId = new Map<number, Gear>()
  for (const gear of rows as unknown as Gear[]) {
    byId.set(gear.id, gear)
    const list = byName.get(gear.name) ?? []
    list.push(gear)
    byName.set(gear.name, list)
  }
  const bySet = new Map<number, GearSet>()
  for (const set of sets as unknown as GearSet[]) {
    for (const part of Object.values(set.itemIds)) {
      const gear = byId.get(part.ids[0])
      if (gear) {
        part.name ??= gear.name
        part.typeName ??= gearSlot(gear)
      }
    }
    bySet.set(set.setItemId, set)
  }
  const list: EquipmentRow[] = Array.from(
    [...byId.values()].filter((g) => g.gearType !== '169'),
    ({ id, name, category, gearType, cash, props, setItemId }) => ({
      id,
      name: name || '',
      category,
      gearType,
      cash,
      reqLevel: props.reqLevel ?? 0,
      reqJob: props.reqJob ?? 0,
      setItemId
    })
  ).sort((a, b) => a.id - b.id)
  return {
    byName,
    bySet,
    byId,
    list,
    setNames: Object.fromEntries(Array.from(bySet, ([id, set]) => [id, set.name]))
  }
})
export async function matchEquipment(
  { version, items }: EquipmentRequest,
  root: string,
  resolve: Parameters<typeof source>[2]
): Promise<EquipmentMatch[] | null> {
  if (!Array.isArray(items) || items.length > 100 || typeof version !== 'string')
    throw new Error('Invalid equipment request')
  try {
    const { byName, bySet } = await source(root, version, resolve)
    return items.map((item) => {
      const result = matchGear(item, byName)
      return {
        ...result,
        set: result.gear?.setItemId == null ? null : (bySet.get(result.gear.setItemId) ?? null)
      }
    })
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Missing input:')) return null
    throw error
  }
}

async function browserSource(...args: Parameters<typeof source>) {
  if (typeof args[1] !== 'string') throw new Error('Invalid version')
  try {
    return await source(...args)
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Missing input:')) return null
    throw error
  }
}
export async function listEquipment(...args: Parameters<typeof source>) {
  return (await browserSource(...args))?.list ?? null
}
export async function equipmentSetNames(...args: Parameters<typeof source>) {
  return (await browserSource(...args))?.setNames ?? {}
}
function validId(id: number) {
  return Number.isSafeInteger(id) && id > 0
}
export async function getEquipment(id: number, ...args: Parameters<typeof source>) {
  if (!validId(id)) throw new Error('Invalid equipment id')
  const data = await browserSource(...args)
  const gear = data?.byId.get(id)
  if (!gear || !data) return null
  return { gear, set: gear.setItemId == null ? null : (data.bySet.get(gear.setItemId) ?? null) }
}

const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
async function readIcon(root: string, id: number | string) {
  try {
    const bytes = await readFile(join(root, id + '.png'))
    if (bytes.length < 24 || bytes.length > 1024 * 1024 || !bytes.subarray(0, 8).equals(png))
      return null
    return 'data:image/png;base64,' + bytes.toString('base64')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}
export async function equipmentIcons(root: string, ids: number[]) {
  if (!Array.isArray(ids) || ids.length > 200 || !Array.from(ids).every(validId))
    throw new Error('Invalid equipment icons')
  return Object.fromEntries(
    await Promise.all(
      Array.from(new Set(ids), async (id) => [id, await readIcon(root, id)] as const)
    )
  )
}

export async function equipmentUiIcons(root: string) {
  const dir = join(root, 'ui')
  const files = await readdir(dir).catch(() => [])
  const icons: Record<string, string> = {}
  await Promise.all(
    files
      .filter((file) => /^\w+\.png$/.test(file))
      .map(async (file) => {
        const key = file.slice(0, -4)
        const url = await readIcon(dir, key).catch(() => null)
        if (url) icons[key] = url
      })
  )
  return icons
}
