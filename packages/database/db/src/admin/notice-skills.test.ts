import assert from 'node:assert/strict';
import { test } from 'node:test';

import { changeNumbers, matchMentions, noticeLines, noticeVersion, parseNoticeMentions, titleJob, type SkillRow } from './notice-skills';

const jobNames = ['히어로', '비숍', '듀얼블레이더', '데몬슬레이어', '메카닉', '일리움'];

test('noticeLines: 블록 끝에서 줄을 나누고 태그 · 엔티티를 지운다', () => {
  assert.deepEqual(noticeLines('<p>■ 히어로</p><p>- 레이지&nbsp;업라이징<br>· 31%에서 76%로</p><div>&lt;a&gt; &#39;x&#39;</div>'), [
    '■ 히어로',
    '- 레이지 업라이징',
    '· 31%에서 76%로',
    "<a> 'x'",
  ]);
});

test('changeNumbers: 「A에서 B로」 수치 쌍', () => {
  assert.deepEqual(changeNumbers('데미지가 마스터 레벨 기준 868%에서 1194%로 증가, 11회에서 8회로 감소'), [
    { from: '868', to: '1194' },
    { from: '11', to: '8' },
  ]);
  assert.deepEqual(changeNumbers('마스터 레벨이 30에서 20으로 변경됩니다.'), [{ from: '30', to: '20' }]);
});

test('parseNoticeMentions: 직업 제목 · 별칭 · 공통 제목 · 나열 · 여러 스킬 한 줄', () => {
  const lines = [
    '■ 공통',
    '- 에르다 노바',
    '· 공격 범위가 80% 증가됩니다.',
    '■ 히어로',
    '- 레이지 업라이징',
    '· 데미지가 100%에서 120%로 증가됩니다.',
    '- 스킬 설명이 변경됩니다.',
    '■ 듀얼블레이드',
    '- 블레이드 스톰',
    '■ 데몬 슬레이어',
    '- 데몬 슬래시',
    '■ HEXA 매트릭스 초기화 스크롤 지원',
    '- 히어로',
    '- 비숍',
    '■ 일리움',
    '- 블레스 마크, 블레스 마크 숙련',
    '· 공통 변경',
    '· 비숍 – 엔젤스 플레지, 프레이',
  ];
  const got = parseNoticeMentions(lines, { jobNames }).map((m) => [m.job, m.heading, m.name, m.kind, m.changes.length]);
  assert.deepEqual(got, [
    [null, '공통', '에르다 노바', 'entry', 1],
    ['히어로', null, '레이지 업라이징', 'entry', 1],
    ['듀얼블레이더', null, '블레이드 스톰', 'entry', 0],
    ['데몬슬레이어', null, '데몬 슬래시', 'entry', 0],
    ['일리움', null, '블레스 마크', 'entry', 1],
    ['일리움', null, '블레스 마크 숙련', 'entry', 1],
    ['비숍', null, '엔젤스 플레지', 'list', 0],
    ['비숍', null, '프레이', 'list', 0],
  ]);
});

test('parseNoticeMentions: 제목에서 정한 직업은 차수 제목에서도 유지된다', () => {
  const got = parseNoticeMentions(['■ 1차 스킬 변경점', '- 제트 부스터', '■ 2차 스킬 변경점', '- 메탈아머'], { jobNames, titleJob: '메카닉' });
  assert.deepEqual(
    got.map((m) => [m.job, m.heading, m.name]),
    [
      ['메카닉', '1차 스킬 변경점', '제트 부스터'],
      ['메카닉', '2차 스킬 변경점', '메탈아머'],
    ],
  );
});

test('noticeVersion · titleJob', () => {
  assert.deepEqual(noticeVersion('클라이언트 1.2.419(5) 업데이트 안내'), { version: '1.2.419', minor: '5' });
  assert.deepEqual(noticeVersion('클라이언트 1.2.422 업데이트 안내 (메카닉 리마스터)'), { version: '1.2.422', minor: null });
  assert.equal(noticeVersion('공지'), undefined);
  assert.equal(titleJob('클라이언트 1.2.422 업데이트 안내 (메카닉 리마스터)', jobNames), '메카닉');
  assert.equal(titleJob('클라이언트 1.2.419 업데이트 안내 (스킬 조정)', jobNames), null);
});

test('matchMentions: 직업 범위 · 보이는 행 우선 · 공통 · 이전 버전', () => {
  const row = (skillID: string, jobID: string, skillName: string, invisible = 'False'): SkillRow => ({ skillID, jobID, skillName, invisible });
  const skills = [
    row('1121001', '112', '레이지 업라이징'),
    row('1121002', '112', '레이지 업라이징', 'True'),
    row('500061001', '50006', '레이지 업라이징'),
    row('2311001', '231', '레이지 업라이징'),
    row('400001008', '40000', '에르다 노바'),
    row('1001', '100', '공용 스킬'),
    row('2001', '200', '공용 스킬'),
  ];
  const previous = [row('2311009', '231', '텔레포트 마스터리')];
  const mention = (job: string | null, name: string, heading: string | null = null) => ({ job, heading, name, kind: 'entry' as const, changes: [] });
  const got = matchMentions(
    [
      mention('히어로', '레이지 업라이징'),
      mention('히어로', '에르다 노바'),
      mention(null, '공용 스킬'),
      mention(null, '공용 스킬', '모험가 공통'),
      mention('비숍', '텔레포트 마스터리'),
      mention('비숍', '없는 스킬'),
    ],
    { skills, previous, jobIds: { 히어로: ['100', '110', '111', '112'], 비숍: ['200', '230', '231', '232'] } },
  );
  assert.deepEqual(
    got.map((m) => [m.status, m.skillIds]),
    [
      ['matched', ['1121001', '500061001']],
      ['matched', ['400001008']],
      ['ambiguous', ['1001', '2001']],
      ['matched', ['1001', '2001']],
      ['previous', []],
      ['none', []],
    ],
  );
});
