/**
 * zero/namu.md(나무위키 0차 섹션 목차를 붙여 넣은 파일)를 읽어 0차 jobID 스킬과 맞춘다.
 *
 * 양식
 * - `# 직업명[, 직업명...]` 또는 `# 묶음 이름`(groupAliases)
 * - 번호가 두 단계 이상인 줄(`2.1. 스킬명`)이 스킬이다. 한 단계 줄(`2. 0차: ...`)과 ``` 줄은 무시한다.
 * - `(링크 스킬)` 표시는 떼고 link 플래그로 남긴다.
 * - 줄 끝 `// 메모`는 무시한다.
 */
import { readFileSync } from 'node:fs';

import { archerClassNames, mageClassNames, pirateClassNames, thiefClassNames, warriorClassNames } from '../../../packages/game-data/class/src/className';

const branchClassNames = {
  전사: warriorClassNames,
  마법사: mageClassNames,
  궁수: archerClassNames,
  도적: thiefClassNames,
  해적: pirateClassNames,
} as const;

/** 스킬 이름 괄호 안에 올 수 있는 그 직업의 표기: 직업명, 나무위키 표기, 계열(전사·마법사…) */
export function getClassSuffixes(className: string): string[] {
  const namuNames = Object.entries(classNameAliases)
    .filter(([, value]) => value === className)
    .map(([key]) => key);
  const branches = Object.entries(branchClassNames)
    .filter(([, names]) => (names as readonly string[]).includes(className))
    .map(([branch]) => branch);
  return [className, ...namuNames, ...branches];
}

/** 여러 직업을 가리키는 제목 */
export const groupAliases: Record<string, readonly string[]> = {
  모험가: [
    '히어로',
    '팔라딘',
    '다크나이트',
    '아크메이지(불,독)',
    '아크메이지(썬,콜)',
    '비숍',
    '보우마스터',
    '신궁',
    '패스파인더',
    '나이트로드',
    '섀도어',
    '듀얼블레이더',
    '바이퍼',
    '캡틴',
    '캐논마스터',
  ],
  노블레스: ['소울마스터', '플레임위자드', '윈드브레이커', '나이트워커', '스트라이커'],
  레지스탕스: ['배틀메이지', '와일드헌터', '메카닉', '블래스터'],
};

/** 나무위키 표기 → 프로젝트 표기 */
export const classNameAliases: Record<string, string> = {
  듀얼블레이드: '듀얼블레이더',
  캐논슈터: '캐논마스터',
};

/** 번호가 두 단계 이상이지만 스킬이 아닌 제목 */
const sectionTitles = new Set(['시티즌', '스킬', '스킬 관련 설명']);

export type NamuSkill = {
  heading: string;
  classes: string[];
  line: number;
  rawName: string;
  /** (링크 스킬) 등 괄호 주석을 뗀 이름 */
  name: string;
  link: boolean;
  /** 같은 제목 안에서 가장 얕은 스킬 줄보다 깊은 줄(하위 항목일 수 있음) */
  nested: boolean;
};

export type NamuParseResult = {
  skills: NamuSkill[];
  headings: { heading: string; classes: string[]; unknownClasses: string[]; skillCount: number }[];
};

export const normalizeName = (name: string) => name.replace(/\s+/g, '').replace(/[：:]/g, ':');

export function parseNamu(path: string, knownClasses: ReadonlySet<string>): NamuParseResult {
  const skills: NamuSkill[] = [];
  const headings: NamuParseResult['headings'] = [];
  let current: NamuParseResult['headings'][number] | null = null;

  readFileSync(path, 'utf8')
    .split(/\r?\n/)
    .forEach((rawLine, index) => {
      const line = rawLine.replace(/\s*\/\/.*$/, '').trim();
      if (!line || line.startsWith('```')) return;

      if (line.startsWith('# ')) {
        const heading = line.slice(2).trim();
        const names = groupAliases[heading] ?? heading.split(/,\s+/).map((name) => classNameAliases[name] ?? name);
        current = {
          heading,
          classes: names.filter((name) => knownClasses.has(name)),
          unknownClasses: names.filter((name) => !knownClasses.has(name)),
          skillCount: 0,
        };
        headings.push(current);
        return;
      }

      const match = /^(\d+(?:\.\d+)+)\.\s+(.+)$/.exec(line);
      if (!match || !current) return;
      const depth = match[1].split('.').length;
      const rawName = match[2].trim();
      if (sectionTitles.has(rawName)) return;

      const link = /\(링크\s*스킬\)/.test(rawName);
      const name = rawName.replace(/\s*\(링크\s*스킬\)\s*/, '').trim();
      skills.push({ heading: current.heading, classes: current.classes, line: index + 1, rawName, name, link, nested: false, depth } as NamuSkill & { depth: number });
      current.skillCount += 1;
    });

  for (const heading of headings) {
    const inHeading = skills.filter((skill) => skill.heading === heading.heading) as (NamuSkill & { depth: number })[];
    const minDepth = Math.min(...inHeading.map((skill) => skill.depth));
    for (const skill of inHeading) {
      skill.nested = skill.depth > minDepth;
      delete (skill as { depth?: number }).depth;
    }
  }

  return { skills, headings };
}

type SkillLike = { jobID: string; skillID: string; skillName: string };

/**
 * 나무위키 이름 하나를 0차 jobID 스킬과 맞춘다.
 * 1) 띄어쓰기를 무시하고 이름이 같은 스킬
 * 2) 없으면 `이름(괄호)` 형태의 스킬 가운데 괄호 안이 그 직업을 가리키는 것
 *    (예: 인빈서블 빌리프(히어로), 파이렛 블레스(캐논슈터), 시그너스 블레스(전사))
 */
export function matchNamuSkill(name: string, className: string, zeroSkills: readonly SkillLike[]): SkillLike[] {
  const suffixes = new Set(getClassSuffixes(className).map((suffix) => normalizeName(suffix).replace(/[()]/g, '')));
  const target = normalizeName(name);
  const exact = zeroSkills.filter((skill) => normalizeName(skill.skillName) === target);
  if (exact.length > 0) return exact;

  return zeroSkills.filter((skill) => {
    const parsed = /^(.*)\((.+)\)$/.exec(skill.skillName);
    if (!parsed || normalizeName(parsed[1]) !== target) return false;
    const suffix = normalizeName(parsed[2]).replace(/[()]/g, '');
    return suffixes.has(suffix);
  });
}
