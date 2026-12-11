import {
  classGroupStatMetaMap,
  classTree,
  finalClassNameMap,
  getFinalClassRaceKey,
  jobRaceLabels,
  specialStatClassMetaMap,
  type ClassGroup,
  type FinalClassName,
} from '@maple/data-class';
import { affiliationKeyMap, classGroupKeyMap } from '@maple/data-core';
import { subWeaponPartMetaMap, weaponTypeMetaMap } from '@maple/data-equipment';
import type { JobClassSeedInput } from '@maple/db/admin';
import { finalClassJobIdMap } from '@maple/generator';

// The catalog uses lower-kebab-case. Taxonomy currently spells this key in camelCase.
function catalogAffiliationKey(key: string): string {
  return key === 'friendsWorld' ? 'friends-world' : key;
}

export function buildJobClassSeedInput() {
  const affiliations = Object.entries(affiliationKeyMap).map(([label, key], sortOrder) => ({ key: catalogAffiliationKey(key), label, sortOrder }));
  const races = Object.entries(jobRaceLabels).map(([key, label], sortOrder) => ({ key, label, sortOrder }));

  type Node = (typeof classTree)[number]['roots'][number];
  const metadata = new Map<string, { affiliationKey: string; groups: readonly ClassGroup[] }>();
  for (const { affiliation, roots } of classTree) {
    const affiliationKey = catalogAffiliationKey(affiliationKeyMap[affiliation]);
    function visit(node: Node, inheritedGroups: readonly ClassGroup[]): void {
      const groups = typeof node.classGroup === 'string' ? [node.classGroup] : (node.classGroup ?? inheritedGroups);
      metadata.set(node.className, { affiliationKey, groups });
      node.children?.forEach((child) => visit(child, groups));
    }
    roots.forEach((root) => visit(root, []));
  }

  const unmatchedClasses = new Set<string>();
  const classes: JobClassSeedInput['classes'] = (Object.keys(finalClassNameMap) as FinalClassName[]).map((name) => {
    const key = finalClassNameMap[name];
    const entry = metadata.get(name);
    // The catalog has one group column. For Xenon, use the first group in tree order.
    const group = entry?.groups[0];
    const ids: readonly string[] | undefined = finalClassJobIdMap[name];
    if (!group || !ids || ![6, 8].includes(ids.length)) unmatchedClasses.add(key);

    const special = Object.hasOwn(specialStatClassMetaMap, name) ? specialStatClassMetaMap[name as keyof typeof specialStatClassMetaMap] : undefined;
    const defaults = group && classGroupStatMetaMap[group];
    const stages = ids?.length === 8 ? ([0, 1, 1.5, 2, 2.5, 3, 4, 6] as const) : ([0, 1, 2, 3, 4, 6] as const);
    return {
      key,
      source: 'taxonomy',
      displayName: name,
      englishName: null,
      classGroupKey: group ? classGroupKeyMap[group] : null,
      affiliationKey: entry?.affiliationKey ?? null,
      raceKey: getFinalClassRaceKey(key),
      mainStats: special ? [...special.mainStat] : defaults ? [defaults.mainStat] : [],
      subStats: special ? [...special.subStat] : defaults ? [defaults.subStat] : [],
      advancements: (ids ?? []).flatMap((jobId, index) => {
        const stage = stages[index];
        return stage !== undefined ? [{ jobId, stage }] : [];
      }),
    };
  });

  const weapons: JobClassSeedInput['weapons'] = Object.values(subWeaponPartMetaMap).flatMap(({ label, requiredClassKeys }) =>
    requiredClassKeys.map((classKey) => ({ classKey, part: label, slot: 'secondary' })),
  );
  const classByName = new Map<string, string>(Object.entries(finalClassNameMap));
  for (const { label, requiredClass } of Object.values(weaponTypeMetaMap)) {
    if (!requiredClass) continue;
    for (const name of [requiredClass].flat()) {
      const classKey = classByName.get(name);
      if (classKey) weapons.push({ classKey, part: label, slot: 'primary' });
      else unmatchedClasses.add(name);
    }
  }

  const input: JobClassSeedInput = { affiliations, races, classes, weapons };
  return { input, unmatchedClasses: [...unmatchedClasses] };
}
