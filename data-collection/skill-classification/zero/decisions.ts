/**
 * 0차 스킬 분류 결정 (사람이 작성한다)
 *
 * 여기에 적힌 스킬만 직업 데이터에 남긴다. 적히지 않은 0차 스킬은 제외된다.
 *
 * stat
 * - true: 스탯·데미지 계산에 영향을 준다. 직업 간 스탯 관련 스킬을 정확히 알기 위해 표시한다.
 * - false: 계산에는 영향이 없지만 직업 고유 스킬이라 남긴다.
 *
 * 기준 데이터: 1.2.421 (scripts/zero.ts로 candidates와 report를 다시 만든다)
 */

/** 스킬 하나. jobID + skillName으로 찾는다. */
export type ZeroSkillEntry = {
  jobID: string;
  skillName: string;
  /** 같은 jobID 안에 같은 이름이 여러 개일 때 하나만 고른다. 없으면 같은 이름을 모두 포함한다. */
  skillID?: string;
  /** jobID를 함께 쓰는 직업 가운데 일부에만 적용할 때. 없으면 그 jobID를 쓰는 모든 직업. */
  classes?: readonly string[];
  stat: boolean;
  note?: string;
};

/** 모든 0차 jobID에서 이름으로 찾는 스킬 묶음. skillID는 jobID마다 다르다. */
export type ZeroSkillNameGroup = {
  key: string;
  skillNames: readonly string[];
  stat: boolean;
  /** 이름은 같지만 쓰지 않는 skillID */
  excludeSkillIDs?: readonly { skillID: string; reason: string }[];
  note?: string;
};

/** 검토한 뒤 넣지 않기로 한 이름. 여기 없는 미포함 스킬은 아직 검토하지 않은 것으로 본다. */
export type ZeroSkillExclusion = {
  skillNames: readonly string[];
  reason: string;
};

export const commonZeroSkillGroups: readonly ZeroSkillNameGroup[] = [
  {
    key: 'common-stat',
    skillNames: ['정령의 축복', '여제의 축복', '연합의 의지'],
    stat: true,
    note: '모든 0차 jobID에 같은 이름으로 있다.',
  },
  {
    key: 'party-attack-buff',
    skillNames: ['영웅의 메아리', '익스클루시브 스펠', '인탠시브 타임'],
    stat: true,
    note: '직업군마다 이름만 다른 공격력·마력 4% 버프. 영웅의 메아리: 모험가·시그너스·미하일·영웅·레지스탕스·데몬·키네시스, 익스클루시브 스펠: 노바·레프·아니마, 인탠시브 타임: 제로. 레테의 언다잉 엠버(19000)는 레테를 직업 목록에 넣을 때 추가한다.',
    excludeSkillIDs: [
      { skillID: '10001005', reason: '시그너스 영웅의 메아리 옛 버전(2%). 10001215(4%)를 쓴다.' },
      { skillID: '50001005', reason: '미하일 영웅의 메아리 옛 버전(2%). 50001215(4%)를 쓴다.' },
    ],
  },
];

export const excludedZeroSkillNames: readonly ZeroSkillExclusion[] = [
  {
    skillNames: ['달팽이 세마리', '회복', '민첩한 몸놀림'],
    reason: '스탯과 무관한 기본 스킬. 모험가·시그너스·아란·에반·미하일 0차에 있다.',
  },
  {
    skillNames: ['크리스탈 스로우', '잠입', '이피션시'],
    reason: '스탯과 무관한 기본 스킬. 영웅·레지스탕스·데몬·제논·카이저·카데나·일리움·아크 0차에 있다.',
  },
];

export const zeroSkillEntries: readonly ZeroSkillEntry[] = [
  // 시그너스 기사단 · 미하일
  { jobID: '1000', skillName: '엘리멘탈 하모니', stat: true, note: 'STR·DEX·INT·LUK 계열별로 4개' },
  { jobID: '1000', skillName: '엘리멘탈 엑스퍼트', stat: true },
  { jobID: '1000', skillName: '엘리멘탈 슬래시', stat: false },
  { jobID: '1000', skillName: '엘리멘탈 쉬프트', stat: false },
  { jobID: '5000', skillName: '엘리멘탈 엑스퍼트', stat: true },
  { jobID: '5000', skillName: '빛의 수호', stat: true, note: '미하일 링크 스킬. 미하일 본인이 쓰면 데미지 증가 옵션이 추가된다.' },

  // 영웅
  { jobID: '2000', skillName: '되찾은 기억', stat: true },
  { jobID: '2001', skillName: '계승된 의지', stat: true },
  { jobID: '2002', skillName: '왕의 자격', stat: true },
  { jobID: '2003', skillName: '하이 덱스터러티', stat: true },
  { jobID: '2003', skillName: '저지먼트', stat: false },
  { jobID: '2004', skillName: '선파이어', stat: true },
  { jobID: '2004', skillName: '이클립스', stat: true },
  { jobID: '2004', skillName: '이퀄리브리엄', skillID: '20040219', stat: true, note: '20040220과 수치가 같고 설명의 줄바꿈만 달라서 하나만 쓴다.' },
  { jobID: '2004', skillName: '파워 오브 라이트', stat: true },
  { jobID: '2005', skillName: '정령친화', stat: false, note: '아니마 정령친화와 수치가 다르다.' },

  // 레지스탕스 · 데몬 · 제논
  { jobID: '3000', skillName: '히든 피스', classes: ['메카닉'], stat: true },
  { jobID: '3001', skillName: '데스 커스', classes: ['데몬슬레이어'], stat: true },
  { jobID: '3001', skillName: '익시드', classes: ['데몬어벤져'], stat: false },
  { jobID: '3001', skillName: '컨버전 스타포스', skillID: '30010232', classes: ['데몬어벤져'], stat: true, note: '제논(30020300)과 효과가 다르다.' },
  { jobID: '3001', skillName: '블러드 컨트랙트', classes: ['데몬어벤져'], stat: true },
  { jobID: '3002', skillName: '서플러스 서플라이', stat: true },
  { jobID: '3002', skillName: '멀티래터럴 I', stat: true },
  { jobID: '3002', skillName: '컨버전 스타포스', skillID: '30020300', stat: true, note: '데몬어벤져(30010232)와 효과가 다르다.' },

  // 노바
  { jobID: '6000', skillName: '리셔플스위치: 공격모드', stat: true },
  { jobID: '6000', skillName: '리셔플스위치: 방어모드', stat: true },
  { jobID: '6000', skillName: '아이언 윌', stat: true, note: '카이저 링크 스킬. 카이저 본인에게는 모프 게이지 단계당 데미지 증가가 추가된다.' },
  { jobID: '6001', skillName: '트루 석세서', stat: true, note: '엔젤릭버스터 본인이 쓰면 수치만 높아진다.' },

  // 제로 · 키네시스
  { jobID: '10000', skillName: '디바인 포스', stat: true },
  {
    jobID: '10000',
    skillName: '륀느의 가호',
    stat: true,
    note: '다른 직업의 4차 [메이플 용사]. 1차 스킬이라 컴뱃 오더스를 받지 못해 "AP를 직접 투자한 모든 능력치 15% 증가"가 고정이다.',
  },
  { jobID: '10000', skillName: '리졸브 타임', stat: true },
  { jobID: '14000', skillName: '초감각', stat: true },

  // 레프
  { jobID: '15000', skillName: '매직 서킷', stat: true, note: '일리움: 공격력 -> 마력 치환' },
  { jobID: '15001', skillName: '매직 서킷', stat: true, note: '아크: 마력 -> 공격력 치환, 수치 다름' },
  { jobID: '15001', skillName: '컨택트 카라반', stat: true },
  { jobID: '15002', skillName: '매직 서킷', stat: true, note: '아델: 마력 -> 공격력 치환, 수치 다름' },
  { jobID: '15002', skillName: '패이스', stat: true },
  { jobID: '15003', skillName: '매직 서킷', stat: true, note: '칼리: 마력 -> 공격력 치환' },

  // 아니마
  { jobID: '16000', skillName: '정령친화', stat: false },
  { jobID: '16000', skillName: '괴이봉인', stat: true },
  { jobID: '16001', skillName: '정령친화', stat: true },
  { jobID: '16002', skillName: '정령친화', stat: false },
];

/**
 * 0차 jobID 밖에 있지만 조건을 만족하면 붙는 스킬.
 * 조건부 주입 규칙(rawConditionalZeroSkillInjectionRules)으로 처리하며, 여기서는 스탯 관련 여부만 기록한다.
 */
export const conditionalSkillEntries: readonly (ZeroSkillEntry & { condition: string })[] = [
  { jobID: '800040', skillName: '아스트라 인퓨전', classes: ['데몬슬레이어', '데몬어벤져'], condition: 'astraRuinForceShieldLiberated', stat: true },
];
