import assert from 'node:assert/strict';
import { test } from 'node:test';

import { inferSixthParts, type SkillSignal } from './skill-signals';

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
  parts.find((p) => p.parent === parent)?.members.filter((m) => m.show).map((m) => m.skillId);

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
  assert.deepEqual(parents.map((p) => p.skillId), ['161141500', '161141506']);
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
  assert.deepEqual(parents.map((p) => p.skillId), ['155141500', '155141502', '155141508']);
  assert.equal(parts.find((p) => p.parent === '155141508')?.promoted, true);
});
