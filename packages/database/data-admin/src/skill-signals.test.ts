import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dummySkills, isDerivedAttack, inferSixthParts, type SkillSignal } from './skill-signals';

// 1.2.422 원본에서 뽑은 신호(사용자가 확인한 예: 렌·섀도어·아란·아크·낙화 내부 스킬)
const s = (skillId: string, name: string, invisible: boolean, help: boolean, level: boolean, icon: string, text = ''): SkillSignal => ({
  skillId,
  jobId: skillId.slice(0, -4),
  name,
  invisible,
  help: text,
  hasHelp: help,
  hasLevelDesc: level,
  icon,
});
const shown = (parts: ReturnType<typeof inferSixthParts>['parts'], parent: string) =>
  parts
    .find((p) => p.parent === parent)
    ?.members.filter((m) => m.show)
    .map((m) => m.skillId);

test('렌: 부속이 부모보다 앞에 있어도 이름 앞부분으로 묶고, 아이콘이 같고 값이 빈 낙화는 내부 스킬', () => {
  const name = '창룡파천검 : 일매낙화 천비인적';
  const { parents, parts } = inferSixthParts(
    [
      s('161141500', '창룡파천검 : 승천', false, true, true, 'a'),
      s('161141501', '창룡파천검 : 승천', true, false, false, 'a'),
      s('161141502', name + '-낙화', true, true, true, 'b'),
      s('161141503', name + '-진천', true, true, true, 'c'),
      s('161141504', name + '-천강', true, true, true, 'd'),
      s('161141505', name + '-낙화', true, false, false, 'b'),
      s('161141506', name, false, true, true, 'e'),
    ],
    '16114',
  );
  assert.deepEqual(
    parents.map((p) => p.skillId),
    ['161141500', '161141506'],
  );
  assert.deepEqual(shown(parts, '161141506'), ['161141502', '161141503', '161141504']);
  assert.deepEqual(shown(parts, '161141500'), []);
});

test('섀도어: 부모 설명에 나오는 「암살 : 멸」·「분쇄 : 멸」은 무아지경 부속, 레벨 설명 없는 사본은 내부', () => {
  const { parts } = inferSixthParts(
    [
      s('4241500', '일도양단', false, true, true, 'a'),
      s('4241503', '어센틱 다크니스', false, true, true, 'b'),
      s('4241507', '무아지경', false, true, true, 'c', '암살 : 멸, 분쇄 : 멸 최대 #x회 사용 가능'),
      s('4241508', '암살 : 멸', true, true, true, 'd'),
      s('4241509', '분쇄 : 멸', true, true, true, 'e'),
      s('4241510', '분쇄 : 멸', true, true, false, 'e'),
    ],
    '424',
  );
  assert.deepEqual(shown(parts, '4241507'), ['4241508', '4241509']);
});

test('아크: invisible False가 2개면 이어지지 않는 이름(원초의 격류)을 코어로 올린다', () => {
  const { parents, parts } = inferSixthParts(
    [
      s('155141500', '가장 오래된 심연', false, true, true, 'a'),
      s('155141502', '절대 심연의 속삭임', false, true, true, 'b'),
      s('155141506', '원초의 격류', true, false, false, 'c'),
      s('155141508', '원초의 격류', true, true, false, 'c'),
    ],
    '15514',
  );
  assert.deepEqual(
    parents.map((p) => p.skillId),
    ['155141500', '155141502', '155141508'],
  );
  assert.equal(parts.find((p) => p.parent === '155141508')?.promoted, true);
});

test('더미: 같은 이름 묶음에서 설명이 빈 행(invisible 무관), 「이름 - 꼬리」도 같은 이름', () => {
  const rows = [
    { skillID: '1', jobID: '1414', skillName: '쉐도우 배트 VI', invisible: 'False', skillDesc: '박쥐' },
    { skillID: '2', jobID: '1414', skillName: '쉐도우 배트 VI', invisible: 'False', skillDesc: '' },
    { skillID: '3', jobID: '2414', skillName: '느와르 카르트 VI', invisible: 'False', skillDesc: '카드' },
    { skillID: '4', jobID: '2414', skillName: '느와르 카르트 VI - 반전 카드', invisible: 'True', skillDesc: '반전' },
    { skillID: '5', jobID: '9', skillName: '빈 스킬', invisible: 'True', skillDesc: '' },
    { skillID: '6', jobID: '9', skillName: '빈 스킬', invisible: 'True', skillDesc: '' },
  ];
  const help = new Map([
    ['1', { skillID: '1', desc: 'a', h: 'b' }],
    ['3', { skillID: '3', desc: 'a', h: 'b' }],
    ['4', { skillID: '4', desc: 'a', h: '' }],
  ]);
  assert.deepEqual(dummySkills(rows, help).sort(), ['2', '4']);
});

test('지속 공격 파생: 부모에 소비가 있고 이 행은 지속 · 주기 공격', () => {
  const parent = 'MP #mpCon 소비, 최대 #mobCount명의 적을 공격\n재사용 대기시간 #cooltime초';
  assert.equal(isDerivedAttack(parent, '#time초 동안 지속\n일정 주기마다 최대 #mobCount명의 적을 공격'), true);
  assert.equal(isDerivedAttack(parent, 'MP #mpCon 소비, 최대 #mobCount명의 적을 공격, 고고한 청월이 떠오름'), false);
});
