// 표 순서와 문구 사전. #은 지금 평가하는 키 하나만 나타낸다.
export const statPhrases = [
  ['str', '힘', /(?:힘|STR) #$/],
  ['dex', '민첩', /(?:민첩성?|DEX) #$/],
  ['int', '지력', /(?:지력|INT) #$/],
  ['luk', '행운', /(?:행운|LUK) #$/],
  ['all-stat', '올스탯', /(?:모든 능력치|올스탯|올스텟) #$/],
  ['max-hp', '최대 HP', /최대 HP #$/],
  ['max-hp-rate', '최대 HP %', /최대 HP #%$/],
  ['max-mp', '최대 MP', /최대 MP #$/],
  ['max-mp-rate', '최대 MP %', /최대 MP #%$/],
  ['attack-power', '공격력', /공격력 #$/],
  ['magic-power', '마력', /마력 #$/],
  ['attack-power-rate', '공격력 %', /공격력 #%$/],
  ['magic-power-rate', '마력 %', /마력 #%$/],
  ['damage', '데미지', /^데미지 #%$/],
  ['boss-damage', '보스 데미지', /보스 몬스터 공격 시 데미지 #%$/],
  ['normal-damage', '일반 데미지', /일반 몬스터 공격 시 데미지 #%$/],
  ['final-damage', '최종 데미지', /최종 데미지(?: 증가량)? #%$/],
  ['critical-rate', '크리티컬 확률', /크리티컬 확률 #%$/],
  ['critical-damage', '크리티컬 데미지', /크리티컬 데미지 #%$/],
  ['ignore-defense', '방어율 무시', /방어율 (?:무시(?: 효과)? #%|#% (?:추가 )?무시)$/],
  ['ap-stat-rate', 'AP 스탯 %', /AP를 직접 투자한 모든 능력치 #%$/],
  ['mastery', '숙련도', /숙련도(?: 증가량)? #%$/]
] as const
export type StatId = (typeof statPhrases)[number][0]
