/** 잠재능력·어빌리티 등급을 화면에서 같은 기준으로 다루기 위한 키입니다. */
export type GradeKey = 'legendary' | 'unique' | 'epic' | 'rare' | 'normal';

const GRADE_RANK: Record<GradeKey, number> = {
  legendary: 4,
  unique: 3,
  epic: 2,
  rare: 1,
  normal: 0,
};

const GRADE_ALIASES: Record<string, GradeKey> = {
  레전드리: 'legendary',
  legendary: 'legendary',
  유니크: 'unique',
  unique: 'unique',
  에픽: 'epic',
  epic: 'epic',
  레어: 'rare',
  rare: 'rare',
  노멀: 'normal',
  normal: 'normal',
};

export const GRADE_META: Record<GradeKey, { label: string; textClass: string; borderClass: string }> = {
  legendary: { label: 'L', textClass: 'text-grade-legendary', borderClass: 'border-grade-legendary/70' },
  unique: { label: 'U', textClass: 'text-grade-unique', borderClass: 'border-grade-unique/70' },
  epic: { label: 'E', textClass: 'text-grade-epic', borderClass: 'border-grade-epic/70' },
  rare: { label: 'R', textClass: 'text-grade-rare', borderClass: 'border-grade-rare/70' },
  normal: { label: 'N', textClass: 'text-grade-normal', borderClass: 'border-app-border' },
};

export function toGradeKey(grade: string | null | undefined): GradeKey | null {
  if (!grade) return null;

  return GRADE_ALIASES[grade.trim().toLowerCase()] ?? null;
}

/** 두 등급 중 더 높은 등급을 돌려줍니다. 둘 다 없으면 null입니다. */
export function getHigherGrade(...grades: (string | null | undefined)[]): GradeKey | null {
  return grades.reduce<GradeKey | null>((highest, grade) => {
    const key = toGradeKey(grade);

    if (!key) return highest;
    if (!highest) return key;

    return GRADE_RANK[key] > GRADE_RANK[highest] ? key : highest;
  }, null);
}
