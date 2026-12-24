/**
 * 링크 스킬 seed 원천 (1.2.421 `ms_skill.json`, 확정 목록: `@maple/db` docs/REQUESTS/REQ004/link-skills.md).
 * - owner: 링크 보유 직업의 0차 jobID(800000 미만, 렌 16002·레테 19000 포함). 본인 접속 시 적용(3레벨 초월 추가 효과가 있을 수 있다).
 * - receiver: jobID 800000 이상. 링크를 넘겨받은 직업에 적용. 변형이 있으면 그 직업 원본에서 복사되는 링크 레벨(최대 3).
 * - merged: 변형별 receiver 레벨을 합친 링크 정보(모험가 5종·시그너스 블레스·스피릿 오브 프리덤, 최대 3×변형 수).
 *   본인용(owner)도 다른 변형에서 레벨을 받으므로 처음부터 같은 최대 레벨이다.
 * - dummy: 쓰이지 않는 더미 skillID(사용자 확인 2026-12-18). 관계는 남기고 계산에서 뺀다.
 *   merged가 있는 링크(모험가 5종·시그너스·레지스탕스)의 직업별 80만번대 receiver는 최대 3레벨·옛 공식인 GMS 값이라 dummy로 둔다(사용자 확인 2026-12-19).
 *   화면에서는 merged를 「링크용」이라 부른다.
 * - variant: `인빈서블 빌리프(히어로)`처럼 이름 뒤 괄호의 직업별 변형.
 */
export type LinkSkillSeedMember = { skillId: string; skillName: string; jobId: string; role: 'owner' | 'receiver' | 'merged' | 'dummy'; variant: string | null };
export type LinkSkillSeed = { name: string; jobGroup: string; job: string; members: LinkSkillSeedMember[] };

export const linkSkillSeeds: LinkSkillSeed[] = [
  {
    name: '인빈서블 빌리프',
    jobGroup: '모험가',
    job: '모험가 전사',
    members: [
      { skillId: '80002758', skillName: '인빈서블 빌리프', jobId: '800027', role: 'merged', variant: null },
      { skillId: '80004270', skillName: '인빈서블 빌리프', jobId: '800042', role: 'dummy', variant: null },
      { skillId: '0000252', skillName: '인빈서블 빌리프(히어로)', jobId: '000', role: 'owner', variant: '히어로' },
      { skillId: '80002759', skillName: '인빈서블 빌리프(히어로)', jobId: '800027', role: 'dummy', variant: '히어로' },
      { skillId: '0000253', skillName: '인빈서블 빌리프(팔라딘)', jobId: '000', role: 'owner', variant: '팔라딘' },
      { skillId: '80002760', skillName: '인빈서블 빌리프(팔라딘)', jobId: '800027', role: 'dummy', variant: '팔라딘' },
      { skillId: '0000254', skillName: '인빈서블 빌리프(다크나이트)', jobId: '000', role: 'owner', variant: '다크나이트' },
      { skillId: '80002761', skillName: '인빈서블 빌리프(다크나이트)', jobId: '800027', role: 'dummy', variant: '다크나이트' },
    ],
  },
  {
    name: '임피리컬 널리지',
    jobGroup: '모험가',
    job: '모험가 마법사',
    members: [
      { skillId: '80002762', skillName: '임피리컬 널리지', jobId: '800027', role: 'merged', variant: null },
      { skillId: '0000255', skillName: '임피리컬 널리지(아크메이지 불, 독)', jobId: '000', role: 'owner', variant: '아크메이지 불, 독' },
      { skillId: '80002763', skillName: '임피리컬 널리지(아크메이지 불, 독)', jobId: '800027', role: 'dummy', variant: '아크메이지 불, 독' },
      { skillId: '0000256', skillName: '임피리컬 널리지(아크메이지 썬, 콜)', jobId: '000', role: 'owner', variant: '아크메이지 썬, 콜' },
      { skillId: '80002764', skillName: '임피리컬 널리지(아크메이지 썬, 콜)', jobId: '800027', role: 'dummy', variant: '아크메이지 썬, 콜' },
      { skillId: '0000257', skillName: '임피리컬 널리지(비숍)', jobId: '000', role: 'owner', variant: '비숍' },
      { skillId: '80002765', skillName: '임피리컬 널리지(비숍)', jobId: '800027', role: 'dummy', variant: '비숍' },
    ],
  },
  {
    name: '어드벤쳐러 큐리어스',
    jobGroup: '모험가',
    job: '모험가 궁수',
    members: [
      { skillId: '80002766', skillName: '어드벤쳐러 큐리어스', jobId: '800027', role: 'merged', variant: null },
      { skillId: '0000258', skillName: '어드벤쳐러 큐리어스(보우마스터)', jobId: '000', role: 'owner', variant: '보우마스터' },
      { skillId: '80002767', skillName: '어드벤쳐러 큐리어스(보우마스터)', jobId: '800027', role: 'dummy', variant: '보우마스터' },
      { skillId: '0000259', skillName: '어드벤쳐러 큐리어스(신궁)', jobId: '000', role: 'owner', variant: '신궁' },
      { skillId: '80002768', skillName: '어드벤쳐러 큐리어스(신궁)', jobId: '800027', role: 'dummy', variant: '신궁' },
      { skillId: '0000260', skillName: '어드벤쳐러 큐리어스(패스파인더)', jobId: '000', role: 'owner', variant: '패스파인더' },
      { skillId: '80002769', skillName: '어드벤쳐러 큐리어스(패스파인더)', jobId: '800027', role: 'dummy', variant: '패스파인더' },
    ],
  },
  {
    name: '시프 커닝',
    jobGroup: '모험가',
    job: '모험가 도적',
    members: [
      { skillId: '80002770', skillName: '시프 커닝', jobId: '800027', role: 'merged', variant: null },
      { skillId: '0000261', skillName: '시프 커닝(나이트로드)', jobId: '000', role: 'owner', variant: '나이트로드' },
      { skillId: '80002771', skillName: '시프 커닝(나이트로드)', jobId: '800027', role: 'dummy', variant: '나이트로드' },
      { skillId: '0000262', skillName: '시프 커닝(섀도어)', jobId: '000', role: 'owner', variant: '섀도어' },
      { skillId: '80002772', skillName: '시프 커닝(섀도어)', jobId: '800027', role: 'dummy', variant: '섀도어' },
      { skillId: '0000263', skillName: '시프 커닝(듀얼블레이드)', jobId: '000', role: 'owner', variant: '듀얼블레이드' },
      { skillId: '80002773', skillName: '시프 커닝(듀얼블레이드)', jobId: '800027', role: 'dummy', variant: '듀얼블레이드' },
    ],
  },
  {
    name: '파이렛 블레스',
    jobGroup: '모험가',
    job: '모험가 해적',
    members: [
      { skillId: '80002774', skillName: '파이렛 블레스', jobId: '800027', role: 'merged', variant: null },
      { skillId: '0000264', skillName: '파이렛 블레스(바이퍼)', jobId: '000', role: 'owner', variant: '바이퍼' },
      { skillId: '80002775', skillName: '파이렛 블레스(바이퍼)', jobId: '800027', role: 'dummy', variant: '바이퍼' },
      { skillId: '0000265', skillName: '파이렛 블레스(캡틴)', jobId: '000', role: 'owner', variant: '캡틴' },
      { skillId: '80002776', skillName: '파이렛 블레스(캡틴)', jobId: '800027', role: 'dummy', variant: '캡틴' },
      { skillId: '0000110', skillName: '파이렛 블레스(캐논슈터)', jobId: '000', role: 'owner', variant: '캐논슈터' },
      { skillId: '80000000', skillName: '파이렛 블레스(캐논슈터)', jobId: '800000', role: 'dummy', variant: '캐논슈터' },
    ],
  },
  {
    name: '빛의 수호',
    jobGroup: '시그너스 기사단',
    job: '미하일',
    members: [
      { skillId: '50001214', skillName: '빛의 수호', jobId: '5000', role: 'owner', variant: null },
      { skillId: '80001140', skillName: '빛의 수호', jobId: '800011', role: 'receiver', variant: null },
    ],
  },
  {
    name: '시그너스 블레스',
    jobGroup: '시그너스 기사단',
    job: '시그너스 직업군',
    members: [
      { skillId: '80000055', skillName: '시그너스 블레스', jobId: '800000', role: 'merged', variant: null },
      { skillId: '10000255', skillName: '시그너스 블레스(전사)', jobId: '1000', role: 'owner', variant: '전사' },
      { skillId: '80000066', skillName: '시그너스 블레스(전사)', jobId: '800000', role: 'dummy', variant: '전사' },
      { skillId: '10000256', skillName: '시그너스 블레스(마법사)', jobId: '1000', role: 'owner', variant: '마법사' },
      { skillId: '80000067', skillName: '시그너스 블레스(마법사)', jobId: '800000', role: 'dummy', variant: '마법사' },
      { skillId: '10000257', skillName: '시그너스 블레스(궁수)', jobId: '1000', role: 'owner', variant: '궁수' },
      { skillId: '80000068', skillName: '시그너스 블레스(궁수)', jobId: '800000', role: 'dummy', variant: '궁수' },
      { skillId: '10000258', skillName: '시그너스 블레스(도적)', jobId: '1000', role: 'owner', variant: '도적' },
      { skillId: '80000069', skillName: '시그너스 블레스(도적)', jobId: '800000', role: 'dummy', variant: '도적' },
      { skillId: '10000259', skillName: '시그너스 블레스(해적)', jobId: '1000', role: 'owner', variant: '해적' },
      { skillId: '80000070', skillName: '시그너스 블레스(해적)', jobId: '800000', role: 'dummy', variant: '해적' },
    ],
  },
  {
    name: '콤보킬 어드밴티지',
    jobGroup: '영웅',
    job: '아란',
    members: [
      { skillId: '20000297', skillName: '콤보킬 어드밴티지', jobId: '2000', role: 'owner', variant: null },
      { skillId: '80000370', skillName: '콤보킬 어드밴티지', jobId: '800003', role: 'receiver', variant: null },
    ],
  },
  {
    name: '룬 퍼시스턴스',
    jobGroup: '영웅',
    job: '에반',
    members: [
      { skillId: '20010294', skillName: '룬 퍼시스턴스', jobId: '2001', role: 'owner', variant: null },
      { skillId: '80000369', skillName: '룬 퍼시스턴스', jobId: '800003', role: 'receiver', variant: null },
    ],
  },
  {
    name: '퍼미에이트',
    jobGroup: '영웅',
    job: '루미너스',
    members: [
      { skillId: '20040218', skillName: '퍼미에이트', jobId: '2004', role: 'owner', variant: null },
      { skillId: '80000005', skillName: '퍼미에이트', jobId: '800000', role: 'receiver', variant: null },
    ],
  },
  {
    name: '엘프의 축복',
    jobGroup: '영웅',
    job: '메르세데스',
    members: [
      { skillId: '20021110', skillName: '엘프의 축복', jobId: '2002', role: 'owner', variant: null },
      { skillId: '80001040', skillName: '엘프의 축복', jobId: '800010', role: 'receiver', variant: null },
    ],
  },
  {
    name: '데들리 인스팅트',
    jobGroup: '영웅',
    job: '팬텀',
    members: [
      { skillId: '20030204', skillName: '데들리 인스팅트', jobId: '2003', role: 'owner', variant: null },
      { skillId: '80000002', skillName: '데들리 인스팅트', jobId: '800000', role: 'receiver', variant: null },
    ],
  },
  {
    name: '구사 일생',
    jobGroup: '영웅',
    job: '은월',
    members: [
      { skillId: '20050286', skillName: '구사 일생', jobId: '2005', role: 'owner', variant: null },
      { skillId: '80000169', skillName: '구사 일생', jobId: '800001', role: 'receiver', variant: null },
    ],
  },
  {
    name: '스피릿 오브 프리덤',
    jobGroup: '레지스탕스',
    job: '레지스탕스 직업군',
    members: [
      { skillId: '80000329', skillName: '스피릿 오브 프리덤', jobId: '800003', role: 'merged', variant: null },
      { skillId: '30000074', skillName: '스피릿 오브 프리덤(마법사)', jobId: '3000', role: 'owner', variant: '마법사' },
      { skillId: '80000333', skillName: '스피릿 오브 프리덤(마법사)', jobId: '800003', role: 'dummy', variant: '마법사' },
      { skillId: '30000075', skillName: '스피릿 오브 프리덤(궁수)', jobId: '3000', role: 'owner', variant: '궁수' },
      { skillId: '80000334', skillName: '스피릿 오브 프리덤(궁수)', jobId: '800003', role: 'dummy', variant: '궁수' },
      { skillId: '30000076', skillName: '스피릿 오브 프리덤(해적)', jobId: '3000', role: 'owner', variant: '해적' },
      { skillId: '80000335', skillName: '스피릿 오브 프리덤(해적)', jobId: '800003', role: 'dummy', variant: '해적' },
      { skillId: '30000077', skillName: '스피릿 오브 프리덤(전사)', jobId: '3000', role: 'owner', variant: '전사' },
      { skillId: '80000378', skillName: '스피릿 오브 프리덤(전사)', jobId: '800003', role: 'dummy', variant: '전사' },
    ],
  },
  {
    name: '하이브리드 로직',
    jobGroup: '레지스탕스',
    job: '제논',
    members: [
      { skillId: '30020233', skillName: '하이브리드 로직', jobId: '3002', role: 'owner', variant: null },
      { skillId: '80000047', skillName: '하이브리드 로직', jobId: '800000', role: 'receiver', variant: null },
    ],
  },
  {
    name: '데몬스 퓨리',
    jobGroup: '레지스탕스',
    job: '데몬 슬레이어',
    members: [
      { skillId: '30010112', skillName: '데몬스 퓨리', jobId: '3001', role: 'owner', variant: null },
      { skillId: '80000001', skillName: '데몬스 퓨리', jobId: '800000', role: 'receiver', variant: null },
    ],
  },
  {
    name: '와일드 레이지',
    jobGroup: '레지스탕스',
    job: '데몬 어벤져',
    members: [
      { skillId: '30010241', skillName: '와일드 레이지', jobId: '3001', role: 'owner', variant: null },
      { skillId: '80000050', skillName: '와일드 레이지', jobId: '800000', role: 'receiver', variant: null },
    ],
  },
  {
    name: '아이언 윌',
    jobGroup: '노바',
    job: '카이저',
    members: [
      { skillId: '60000222', skillName: '아이언 윌', jobId: '6000', role: 'owner', variant: null },
      { skillId: '80000006', skillName: '아이언 윌', jobId: '800000', role: 'receiver', variant: null },
    ],
  },
  {
    name: '프라이어 프리퍼레이션',
    jobGroup: '노바',
    job: '카인',
    members: [
      { skillId: '60030241', skillName: '프라이어 프리퍼레이션', jobId: '6003', role: 'owner', variant: null },
      { skillId: '80003015', skillName: '프라이어 프리퍼레이션', jobId: '800030', role: 'receiver', variant: null },
      { skillId: '80003018', skillName: '프라이어 프리퍼레이션', jobId: '800030', role: 'dummy', variant: null },
    ],
  },
  {
    name: '인텐시브 인썰트',
    jobGroup: '노바',
    job: '카데나',
    members: [
      { skillId: '60020218', skillName: '인텐시브 인썰트', jobId: '6002', role: 'owner', variant: null },
      { skillId: '80000261', skillName: '인텐시브 인썰트', jobId: '800002', role: 'receiver', variant: null },
    ],
  },
  {
    name: '소울 컨트랙트',
    jobGroup: '노바',
    job: '엔젤릭버스터',
    members: [
      { skillId: '60011219', skillName: '소울 컨트랙트', jobId: '6001', role: 'owner', variant: null },
      { skillId: '80001155', skillName: '소울 컨트랙트', jobId: '800011', role: 'receiver', variant: null },
      { skillId: '80004283', skillName: '소울 컨트랙트', jobId: '800042', role: 'dummy', variant: null },
    ],
  },
  {
    name: '노블레스',
    jobGroup: '레프',
    job: '아델',
    members: [
      { skillId: '150020241', skillName: '노블레스', jobId: '15002', role: 'owner', variant: null },
      { skillId: '80002857', skillName: '노블레스', jobId: '800028', role: 'receiver', variant: null },
    ],
  },
  {
    name: '전투의 흐름',
    jobGroup: '레프',
    job: '일리움',
    members: [
      { skillId: '150000017', skillName: '전투의 흐름', jobId: '15000', role: 'owner', variant: null },
      { skillId: '80000268', skillName: '전투의 흐름', jobId: '800002', role: 'receiver', variant: null },
    ],
  },
  {
    name: '이네이트 기프트',
    jobGroup: '레프',
    job: '칼리',
    members: [
      { skillId: '150030241', skillName: '이네이트 기프트', jobId: '15003', role: 'owner', variant: null },
      { skillId: '80003224', skillName: '이네이트 기프트', jobId: '800032', role: 'receiver', variant: null },
    ],
  },
  {
    name: '무아',
    jobGroup: '레프',
    job: '아크',
    members: [
      { skillId: '150010241', skillName: '무아', jobId: '15001', role: 'owner', variant: null },
      { skillId: '80000514', skillName: '무아', jobId: '800005', role: 'receiver', variant: null },
    ],
  },
  {
    name: '강체',
    jobGroup: '아니마',
    job: '렌',
    members: [
      { skillId: '160020001', skillName: '강체', jobId: '16002', role: 'owner', variant: null },
      { skillId: '80003877', skillName: '강체', jobId: '800038', role: 'receiver', variant: null },
    ],
  },
  {
    name: '자연의 벗',
    jobGroup: '아니마',
    job: '라라',
    members: [
      { skillId: '160010001', skillName: '자연의 벗', jobId: '16001', role: 'owner', variant: null },
      { skillId: '80003058', skillName: '자연의 벗', jobId: '800030', role: 'receiver', variant: null },
      { skillId: '80003070', skillName: '자연의 벗', jobId: '800030', role: 'dummy', variant: null },
    ],
  },
  {
    name: '자신감',
    jobGroup: '아니마',
    job: '호영',
    members: [
      { skillId: '160000001', skillName: '자신감', jobId: '16000', role: 'owner', variant: null },
      { skillId: '80000609', skillName: '자신감', jobId: '800006', role: 'receiver', variant: null },
    ],
  },
  {
    name: '륀느의 축복',
    jobGroup: '초월자',
    job: '제로',
    members: [
      { skillId: '100000271', skillName: '륀느의 축복', jobId: '10000', role: 'owner', variant: null },
      { skillId: '80000110', skillName: '륀느의 축복', jobId: '800001', role: 'receiver', variant: null },
    ],
  },
  {
    name: '판단',
    jobGroup: '프렌즈 월드',
    job: '키네시스',
    members: [
      { skillId: '140000292', skillName: '판단', jobId: '14000', role: 'owner', variant: null },
      { skillId: '80000188', skillName: '판단', jobId: '800001', role: 'receiver', variant: null },
    ],
  },
  {
    name: '커버넌트',
    jobGroup: '마족',
    job: '레테',
    members: [
      { skillId: '190000000', skillName: '커버넌트', jobId: '19000', role: 'owner', variant: null },
      { skillId: '80004160', skillName: '커버넌트', jobId: '800041', role: 'receiver', variant: null },
    ],
  },
];
