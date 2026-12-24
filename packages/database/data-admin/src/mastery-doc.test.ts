import assert from 'node:assert/strict';
import { test } from 'node:test';

import { iconOrder, parseMasteryDoc, parseMasteryIcons, resolveMastery, sectionApplies } from './mastery-doc';
import type { SkillSignal } from './skill-signals';

const s = (skillId: string, name: string, invisible = false, help = '', full = true): SkillSignal => ({
  skillId,
  jobId: skillId.slice(0, -4),
  name,
  invisible,
  help,
  hasHelp: full,
  hasLevelDesc: full,
  icon: skillId,
});

test('문서 읽기: 제목 괄호 메모·이전 절·x.2 절을 건너뛰고, 구성이 없으면 제목을 구성으로', () => {
  const docs = parseMasteryDoc(`## 아크메이지(불,독)

9.1.1. 플레임 스윕 VI
9.1.2. A VI / B VI

## 칼리 (메모)

10.1.1. 아츠 VI(1)
10.1.1.1. 아츠 : 플러리 VI
10.1.1.1.1 아츠 : 허/실 VI
10.2. 강화 코어
10.2.1. 보이드 버스트 강화

## 메카닉 (1.2.422 리마스터 이전)

10.1.1. 옛 스킬 VI
`);
  assert.deepEqual(
    docs.map((d) => d.name),
    ['아크메이지(불,독)', '칼리'],
  );
  assert.deepEqual(
    docs[0].cores.map((c) => c.members),
    [['플레임 스윕 VI'], ['A VI', 'B VI']],
  );
  assert.deepEqual(docs[1].cores, [{ title: '아츠 VI(1)', members: ['아츠 : 플러리 VI', '아츠 : 허/실 VI'] }]);
});

test('원본 대응: 설명에 나오는 문서 밖 스킬은 부속, 이어지지 않는 보이는 스킬은 스킬 코어 예외', () => {
  const doc = parseMasteryDoc(`## 섀도어

9.1.1. 암살 VI
9.1.2. 메소 VI
9.1.3. C VI
9.1.4. D VI / 솔루나 파워 Ⅱ
`)[0];
  const r = resolveMastery(
    doc,
    [
      s('4241000', '암살 VI', false, '일정 시간마다 분쇄 VI로 강화'),
      s('4241001', '분쇄 VI'),
      s('4241002', '메소 VI'),
      s('4241003', 'C VI'),
      s('4241004', 'D VI'),
      s('4241005', '솔루나 파워 II'),
      s('4240507', '암영난참'),
      s('4241500', '스킬 코어'),
    ],
    '424',
  );
  assert.deepEqual(r.problems, []);
  assert.deepEqual(
    r.cores[0].parts.map((p) => [p.parent.skillId, p.part.skillId]),
    [['4241000', '4241001']],
  );
  assert.deepEqual(
    r.cores[3].members.map((m) => m.skillId),
    ['4241004', '4241005'],
  );
  assert.deepEqual(
    r.skillCoreExtras.map((x) => x.skillId),
    ['4240507'],
  );
});

test('버전 절: 「이전」은 그 버전 미만, 「후」는 이상에만 쓴다', () => {
  const md = `## 메카닉 (1.2.422 리마스터 이전)

10.1.1. 옛 스킬 VI

## 메카닉 (1.2.422 리마스터 후)

9.1.1. 새 스킬 VI
`;
  assert.deepEqual(
    parseMasteryDoc(md, '1.2.419')[0].cores.map((c) => c.title),
    ['옛 스킬 VI'],
  );
  assert.deepEqual(
    parseMasteryDoc(md, '1.2.422')[0].cores.map((c) => c.title),
    ['새 스킬 VI'],
  );
  assert.equal(sectionApplies('레테 (1.2.416 추가)', '1.2.419'), true);
  assert.equal(sectionApplies('레테 (1.2.416 추가)', '1.2.415'), false);
});

test('새로 생기는 스킬(이름에 VI 없음)은 제목에 붙이고, 줄인 제목의 VI 구성은 붙이지 않는다', () => {
  const [hero, evan] = parseMasteryDoc(`## 히어로

9.1.3. 오라 블레이드 VI
9.1.3.1. 오라 블레이드 VI
9.1.3.2. 퓨리어스 엣지

## 에반

9.1.1. 스위프트 / 썬더 VI
9.1.1.1. 드래곤 스위프트 VI
9.1.1.2. 서클 오브 썬더 VI
`);
  assert.equal(hero.cores[0].title, '오라 블레이드 VI / 퓨리어스 엣지');
  assert.equal(evan.cores[0].title, '스위프트 / 썬더 VI');
});

test('아이콘 문서: 위치 표시(좌·우·상)로 조각 순서를 정하고, 코어 이름으로 줄을 찾는다', () => {
  const icons = parseMasteryIcons(`## 히어로

- 레이징 블로우 VI
- 인사이징 VI(좌) / 발할라 VI(우) / 파이널 어택 VI(상)
`);
  const lines = icons.get('히어로');
  assert.deepEqual(lines?.[1], ['파이널 어택 VI', '인사이징 VI', '발할라 VI']);
  const core = { title: '발할라 VI / 인사이징 VI / 파이널 어택 VI', members: [s('1121000', '발할라 VI'), s('1121001', '인사이징 VI'), s('1121002', '파이널 어택 VI')], parts: [] };
  assert.deepEqual(iconOrder(core, lines), ['1121002', '1121001', '1121000']);
  // 문서에 없으면 제목 순서, 줄인 이름(IRON-B VI)은 「 : 」 뒤로 찾는다
  const mech = {
    title: 'SPLASH-F VI / IRON-B VI',
    members: [s('35141000', '매시브 파이어 : SPLASH-F VI')],
    parts: [{ parent: s('35141000', '매시브 파이어 : SPLASH-F VI'), part: s('35141001', '매시브 파이어 : IRON-B VI', true) }],
  };
  assert.deepEqual(iconOrder(mech, undefined), ['35141000', '35141001']);
});

test('「(부속)」 줄은 위 단계 줄의 부속', () => {
  const [job] = parseMasteryDoc(
    ['## 호영', '10.1.1. 멸화염 : 천 VI', '10.1.1.1. 멸화염 : 천 VI', '10.1.1.1.1. 멸화염 : 허/실 VI (부속)', '10.1.1.2. 천지만물', '10.1.1.2.1. 멸화염 : 천 VI (부속)'].join('\n'),
  );
  assert.deepEqual(job.cores[0].members, ['멸화염 : 천 VI', '천지만물']);
  assert.deepEqual(job.cores[0].partLines, [
    { name: '멸화염 : 허/실 VI', parent: '멸화염 : 천 VI' },
    { name: '멸화염 : 천 VI', parent: '천지만물' },
  ]);
});
