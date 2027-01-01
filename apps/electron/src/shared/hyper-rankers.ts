/**
 * 랭커 하이퍼 패시브 집계(사용자 요청 2027-01-01). 넥슨 Open API 랭킹(ranking/overall)으로 직업별 상위 캐릭터를 받고,
 * 캐릭터마다 하이퍼 패시브(character/skill?character_skill_grade=hyperpassive)만 조회해 누적한다.
 * 웹 랭킹 페이지(maplestory.nexon.com/N23Ranking)는 robots.txt가 막아 쓰지 않는다.
 */

/** ranking/overall class 값(API 문서 18_ko_script20261022021131.yaml, 2027-01-01 확인) */
export const rankingClasses = [
  '초보자-전체 전직',
  '전사-전체 전직',
  '전사-검사',
  '전사-파이터',
  '전사-페이지',
  '전사-스피어맨',
  '전사-크루세이더',
  '전사-나이트',
  '전사-버서커',
  '전사-히어로',
  '전사-팔라딘',
  '전사-다크나이트',
  '마법사-전체 전직',
  '마법사-매지션',
  '마법사-위자드(불,독)',
  '마법사-위자드(썬,콜)',
  '마법사-클레릭',
  '마법사-메이지(불,독)',
  '마법사-메이지(썬,콜)',
  '마법사-프리스트',
  '마법사-아크메이지(불,독)',
  '마법사-아크메이지(썬,콜)',
  '마법사-비숍',
  '궁수-전체 전직',
  '궁수-아처',
  '궁수-헌터',
  '궁수-사수',
  '궁수-레인저',
  '궁수-저격수',
  '궁수-보우마스터',
  '궁수-신궁',
  '궁수-아처(패스파인더)',
  '궁수-에인션트아처',
  '궁수-체이서',
  '궁수-패스파인더',
  '도적-전체 전직',
  '도적-로그',
  '도적-어쌔신',
  '도적-시프',
  '도적-허밋',
  '도적-시프마스터',
  '도적-나이트로드',
  '도적-섀도어',
  '도적-세미듀어러',
  '도적-듀어러',
  '도적-듀얼마스터',
  '도적-슬래셔',
  '도적-듀얼블레이더',
  '해적-전체 전직',
  '해적-해적',
  '해적-인파이터',
  '해적-건슬링거',
  '해적-캐논슈터',
  '해적-버커니어',
  '해적-발키리',
  '해적-캐논블래스터',
  '해적-바이퍼',
  '해적-캡틴',
  '해적-캐논마스터',
  '기사단-전체 전직',
  '기사단-노블레스',
  '기사단-소울마스터',
  '기사단-플레임위자드',
  '기사단-윈드브레이커',
  '기사단-나이트워커',
  '기사단-스트라이커',
  '기사단-미하일',
  '아란-전체 전직',
  '에반-전체 전직',
  '레지스탕스-전체 전직',
  '레지스탕스-시티즌',
  '레지스탕스-배틀메이지',
  '레지스탕스-와일드헌터',
  '레지스탕스-메카닉',
  '레지스탕스-데몬슬레이어',
  '레지스탕스-데몬어벤져',
  '레지스탕스-제논',
  '레지스탕스-블래스터',
  '메르세데스-전체 전직',
  '팬텀-전체 전직',
  '루미너스-전체 전직',
  '카이저-전체 전직',
  '엔젤릭버스터-전체 전직',
  '초월자-전체 전직',
  '초월자-제로',
  '은월-전체 전직',
  '프렌즈 월드-전체 전직',
  '프렌즈 월드-키네시스',
  '카데나-전체 전직',
  '일리움-전체 전직',
  '아크-전체 전직',
  '호영-전체 전직',
  '아델-전체 전직',
  '카인-전체 전직',
  '라라-전체 전직',
  '칼리-전체 전직',
  '렌-전체 전직',
  '레테-전체 전직',
  'name: ocid',
  'name: page',
  'Ranking',
  '유니온 랭킹 정보는 최근 2년 데이터만 조회 가능합니다.'
] as const

const special: Record<string, string> = { 제로: '초월자-전체 전직' }

/** 앱 직업(representativeName) → 랭킹 class 값. 4차 이름이 같은 값 → 「직업-전체 전직」 순으로 찾는다. */
export function rankingClassOf(name: string): string | null {
  const list: readonly string[] = rankingClasses
  return (
    special[name] ??
    list.find((value) => value.slice(value.indexOf('-') + 1) === name) ??
    list.find((value) => value === name + '-전체 전직') ??
    null
  )
}

/** API 스킬 이름과 데이터 스킬 이름은 띄어쓰기가 다를 수 있어 공백을 빼고 맞춘다. */
export const nameKey = (name: string) => name.replace(/\s+/g, '')

export type HyperRanker = {
  ocid: string
  rank: number
  /** 랭킹 기준일 */
  date: string
  fetchedAt: string
  /** 레벨 1 이상인 하이퍼 패시브 이름 */
  skills: string[]
}
/** 저장 파일: 데이터 루트/nexon/hyper-passives.json. class 값 → 캐릭터 이름 → 결과 */
export type HyperRankerStore = { classes: Record<string, Record<string, HyperRanker>> }
export type HyperSummary = { className: string; total: number; counts: Record<string, number> }
export type HyperCollectResult = HyperSummary & { added: number; message: string }
export type HyperCollectAllResult = { added: number; failed: string[]; message: string }
export type HyperRankerApi = {
  summary: (className: string) => Promise<HyperSummary>
  collect: (className: string, limit: number) => Promise<HyperCollectResult>
  collectAll: (classNames: string[], limit: number) => Promise<HyperCollectAllResult>
  onProgress: (listener: (text: string) => void) => () => void
}

export function summarize(store: HyperRankerStore, className: string): HyperSummary {
  const rankers = Object.values(store.classes[className] ?? {})
  const counts: Record<string, number> = {}
  for (const ranker of rankers)
    for (const skill of ranker.skills) counts[skill] = (counts[skill] ?? 0) + 1
  return { className, total: rankers.length, counts }
}

/** 많이 투자한 순 상위 n개 이름(같은 수면 이름 순) */
export function topSkills(summary: HyperSummary, n = 5): string[] {
  return Object.entries(summary.counts)
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .slice(0, n)
    .map(([name]) => name)
}
