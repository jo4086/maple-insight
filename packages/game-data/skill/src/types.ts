import type { RawJobCategory } from './raw';

export type SkillRawJobCategory = RawJobCategory;

export type LinearDamagePercent = {
  base: number;
  perLevel: number;
};

export type SkillLinkedGroups = {
  skills: readonly string[];
  internalSkills?: readonly string[];
  linkedGroups?: readonly {
    source: string;
    linkedSkills: readonly string[];
  }[];
  derivedSkills?: readonly {
    source: string;
    skills: readonly string[];
  }[];
  /** 그 버전부터 바뀐 skills(메카닉 1.2.422 리마스터). 이 버전 이하에서 가장 늦은 것을 쓴다. */
  since?: readonly {
    version: string;
    skills: readonly string[];
  }[];
};

type LinkedGroup<TSource extends string> = {
  source: TSource;
  linkedSkills: readonly string[];
};

type SkillLinkedGroupsWithSourceConstraint<TSkills extends readonly string[]> = Omit<SkillLinkedGroups, 'skills' | 'linkedGroups'> & {
  skills: TSkills;
  linkedGroups?: readonly LinkedGroup<TSkills[number]>[];
};

export function defineSkillLinkedGroups<const TSkills extends readonly string[]>(
  value: SkillLinkedGroupsWithSourceConstraint<TSkills>,
): SkillLinkedGroupsWithSourceConstraint<TSkills> {
  return value;
}
