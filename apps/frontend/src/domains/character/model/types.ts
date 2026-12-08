import type {
  CharacterAbility,
  CharacterBasic,
  CharacterBeauty,
  CharacterCashItem,
  CharacterDojang,
  CharacterEquipment,
  CharacterHexamatrix,
  CharacterHexamatrixStat,
  CharacterHyperStat,
  CharacterLinkSkill,
  CharacterOtherStat,
  CharacterPet,
  CharacterPopularity,
  CharacterPropensity,
  CharacterSetEffect,
  CharacterSkill,
  CharacterSpecialRing,
  CharacterStat,
  CharacterSymbol,
  CharacterVmatrix,
} from '@maple/contracts';

/** back이 전직 차수별로 묶어 보내는 스킬 조회 결과입니다. */
export interface CharacterSkillGroup {
  /** 전직 차수 @example '6' */
  classLevel: string;
  info: CharacterSkill;
}

/** `/api/character/search` 응답의 data 형식입니다. */
export interface CharacterResponse {
  ability: CharacterAbility;
  basic: CharacterBasic;
  equipment: CharacterEquipment;
  'beauty-equipment': CharacterBeauty;
  'cashitem-equipment': CharacterCashItem;
  dojang: CharacterDojang;
  hexamatrix: CharacterHexamatrix;
  'hexamatrix-stat': CharacterHexamatrixStat;
  'hyper-stat': CharacterHyperStat;
  'link-skill': CharacterLinkSkill;
  'other-stat': CharacterOtherStat;
  'pet-equipment': CharacterPet;
  popularity: CharacterPopularity;
  propensity: CharacterPropensity;
  'set-effect': CharacterSetEffect;
  skill: CharacterSkillGroup[];
  'ring-reserve-skill-equipment': CharacterSpecialRing;
  stat: CharacterStat;
  'symbol-equipment': CharacterSymbol;
  vmatrix: CharacterVmatrix;
}

/** 캐릭터 화면에서 전환하는 정보 영역입니다. */
export type CharacterSectionId = 'equipment' | 'stat' | 'hyper-stat' | 'ability' | 'symbol' | 'set-effect' | 'hexa';
