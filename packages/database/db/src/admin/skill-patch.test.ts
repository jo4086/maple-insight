import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { MentionMatch } from './notice-skills';
import { classifyPatch, diffSkillTables, type SkillTables } from './skill-patch';

const tables = (name: string, damage: string, desc = 'MP 10 소비, 데미지 100%'): SkillTables => ({
  skills: [
    { jobID: '112', skillID: '1121008', skillName: name, skillDesc: '설명', maxLevel: '2', invisible: 'False' },
    { jobID: '112', skillID: '1121099', skillName: '내부 사본', skillDesc: '', maxLevel: '1', invisible: 'True' },
  ],
  levels: [
    { skillID: '1121008', level: '1', levelDesc: 'MP 5 소비' },
    { skillID: '1121008', level: '2', levelDesc: desc },
    { skillID: '1121099', level: '1', levelDesc: 'x' },
  ],
  commons: [{ skillID: '1121008', commonName: 'damage', commonValue: damage }],
});

test('diffSkillTables: 바뀐 부분과 마스터 레벨 설명을 돌려준다', () => {
  const changes = diffSkillTables(tables('레이지 업라이징', '100'), tables('레이지 업라이징', '150', 'MP 10 소비, 데미지 150%'));
  assert.equal(changes.length, 1);
  assert.deepEqual(changes[0].parts, ['level', 'common']);
  assert.deepEqual(changes[0].commons, [{ name: 'damage', before: '100', after: '150' }]);
  assert.equal(changes[0].before?.levelDesc, 'MP 10 소비, 데미지 100%');
  assert.equal(changes[0].after?.level, '2');
});

test('diffSkillTables: 추가 · 삭제 · 이름 변경', () => {
  const before = tables('옛 이름', '1');
  const after = { ...tables('새 이름', '1'), skills: [...tables('새 이름', '1').skills.slice(0, 1), { jobID: '112', skillID: '1121100', skillName: '새 스킬' }] };
  const kinds = diffSkillTables(before, after).map((c) => `${c.skillId}:${c.kind}:${c.parts.join('+')}`);
  assert.deepEqual(kinds, ['1121008:changed:name', '1121099:removed:', '1121100:added:']);
});

const mention = (over: Partial<MentionMatch>): MentionMatch & { noticeId: number } => ({
  noticeId: 812, job: '히어로', heading: null, name: '레이지 업라이징', kind: 'entry', changes: [], status: 'matched', skillIds: [], ...over,
});

test('classifyPatch: 확정 · 공지 없는 변경 · 공지에만 · 못 맞춤', () => {
  const changes = diffSkillTables(tables('레이지 업라이징', '100'), tables('레이지 업라이징', '150'));
  const result = classifyPatch(
    [...changes, { skillId: '1120000', kind: 'removed', parts: [], before: { skillId: '1120000', jobId: '112', name: '없어진 스킬', desc: '', invisible: false, level: null, levelDesc: null }, after: null, commons: [] }],
    [
      mention({ skillIds: ['1121008'] }),
      mention({ name: '바뀌지 않은 스킬', skillIds: ['1121001'] }),
      mention({ name: '없어진 스킬', status: 'previous' }),
      mention({ name: '속죄의 낙인', status: 'none' }),
    ],
  );
  assert.deepEqual(result.confirmed.map((e) => e.skillId), ['1120000', '1121008']);
  assert.deepEqual(result.noticeOnly.map((e) => e.skillId), ['1121001']);
  assert.deepEqual(result.unannounced.map((c) => c.skillId), []);
  assert.deepEqual(result.unmatched.map((m) => m.name), ['속죄의 낙인']);
});
