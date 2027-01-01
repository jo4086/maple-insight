/**
 * 몬스터파크 지역별 1판 퇴장 경험치(고정값, 일요일 · 이벤트 증가 전). 클라이언트 데이터에는 없다(서버 값).
 * 출처: 사용자 제공 표 스크린샷(screenshots/reference/exp-tables/screenshot-20270101-150956.png, 2027-01-02). 표 순서(경험치 오름차순).
 */
export type MonsterParkDungeon = { name: string; minLevel: number; maxLevel: number; exp: bigint };

/** 레벨 구간: 사용자 제공(2027-01-02). 200 ~ 299를 빈틈없이 나눈다. */
export const monsterParkDungeons: readonly MonsterParkDungeon[] = [
  { name: '소멸의 여로', minLevel: 200, maxLevel: 209, exp: 359915080n },
  { name: '츄츄 아일랜드', minLevel: 210, maxLevel: 219, exp: 1285078680n },
  { name: '레헬른', minLevel: 220, maxLevel: 224, exp: 3217660990n },
  { name: '아르카나', minLevel: 225, maxLevel: 229, exp: 4707573370n },
  { name: '모라스', minLevel: 230, maxLevel: 234, exp: 5993511040n },
  { name: '에스페라', minLevel: 235, maxLevel: 239, exp: 6919667370n },
  { name: '셀라스', minLevel: 240, maxLevel: 244, exp: 8712814920n },
  { name: '문브릿지', minLevel: 245, maxLevel: 249, exp: 11716616500n },
  { name: '고통의 미궁', minLevel: 250, maxLevel: 254, exp: 14058901000n },
  { name: '리멘', minLevel: 255, maxLevel: 259, exp: 15552557400n },
  { name: '세르니움', minLevel: 260, maxLevel: 264, exp: 37474604460n },
  { name: '호텔 아르크스', minLevel: 265, maxLevel: 269, exp: 44435446300n },
  { name: '오디움', minLevel: 270, maxLevel: 274, exp: 52818835200n },
  { name: '도원경', minLevel: 275, maxLevel: 279, exp: 76639838000n },
  { name: '아르테리아', minLevel: 280, maxLevel: 284, exp: 107204032000n },
  { name: '카르시온', minLevel: 285, maxLevel: 289, exp: 156017856000n },
  { name: '탈라하트', minLevel: 290, maxLevel: 294, exp: 218575316000n },
  { name: '기어드락', minLevel: 295, maxLevel: 299, exp: 316934208200n },
];

/** 레벨에 맞는 지역(구간 밖이면 undefined) */
export function monsterParkDungeonFor(level: number): MonsterParkDungeon | undefined {
  return monsterParkDungeons.find((d) => level >= d.minLevel && level <= d.maxLevel);
}
