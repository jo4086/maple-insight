import type { ItemEquipment } from '@maple/contracts';

import { GRADE_META, toGradeKey } from '../../../model/grade';

import { cn } from '@/shared/lib/cn';

type PotentialSectionProps = {
  title: string;
  potential: ItemEquipment['potential'];
  enabled: boolean;
};

export const PotentialSection = ({ title, potential, enabled }: PotentialSectionProps) => {
  const lines = potential.options.filter((line) => Boolean(line.option));
  const grade = toGradeKey(potential.grade);

  if (!enabled || (!potential.grade && lines.length === 0)) {
    return (
      <p className="text-gray-400">
        {title} : {enabled ? '없음' : '강화 불가'}
      </p>
    );
  }

  return (
    <div>
      <p className={cn('flex items-center gap-1', grade && GRADE_META[grade].textClass)}>
        {grade && <span className="rounded-sm border border-current px-0.5 text-[10px] leading-none">{GRADE_META[grade].label}</span>}
        <span>
          {title} : {potential.grade}
        </span>
      </p>
      <ul className="mt-0.5">
        {lines.map((line, index) => {
          const lineGrade = toGradeKey(line.grade);

          return (
            <li key={index} className="flex items-center gap-1.5 pl-1">
              <span className={cn('size-1.5 shrink-0 bg-current', lineGrade ? GRADE_META[lineGrade].textClass : 'text-gray-400')} aria-hidden="true" />
              {line.option}
            </li>
          );
        })}
      </ul>
    </div>
  );
};
