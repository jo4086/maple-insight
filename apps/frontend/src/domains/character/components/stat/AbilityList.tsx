import type { CharacterAbility } from '@maple/contracts';

import { GRADE_META, toGradeKey } from '../../model/grade';

import { cn } from '@/shared/lib/cn';

export const AbilityList = ({ ability }: { ability: CharacterAbility }) => {
  const grade = toGradeKey(ability.equipped.grade);

  return (
    <div>
      <p className="mb-2 text-caption text-app-muted">
        프리셋 {ability.presetNo} · <span className={cn('font-bold', grade && GRADE_META[grade].textClass)}>{ability.equipped.grade}</span>
      </p>
      <ul className="flex flex-col gap-1">
        {ability.equipped.info.map((line) => {
          const lineGrade = toGradeKey(line.grade);

          return (
            <li
              key={line.abilityNo}
              className={cn('rounded-md border-l-2 bg-app-surface-2/60 px-3 py-1.5 text-body', lineGrade ? GRADE_META[lineGrade].borderClass : 'border-app-border')}
            >
              {line.value}
            </li>
          );
        })}
      </ul>
    </div>
  );
};
