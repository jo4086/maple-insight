import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseMasteryDoc, resolveMastery } from './mastery-doc';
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
  assert.deepEqual(docs.map((d) => d.name), ['아크메이지(불,독)', '칼리']);
  assert.deepEqual(docs[0].cores.map((c) => c.members), [['플레임 스윕 VI'], ['A VI', 'B VI']]);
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
    [s('4241000', '암살 VI', false, '일정 시간마다 분쇄 VI로 강화'), s('4241001', '분쇄 VI'), s('4241002', '메소 VI'), s('4241003', 'C VI'), s('4241004', 'D VI'), s('4241005', '솔루나 파워 II'), s('4240507', '암영난참'), s('4241500', '스킬 코어')],
    '424',
  );
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.cores[0].parts.map((p) => [p.parent.skillId, p.part.skillId]), [['4241000', '4241001']]);
  assert.deepEqual(r.cores[3].members.map((m) => m.skillId), ['4241004', '4241005']);
  assert.deepEqual(r.skillCoreExtras.map((x) => x.skillId), ['4240507']);
});
