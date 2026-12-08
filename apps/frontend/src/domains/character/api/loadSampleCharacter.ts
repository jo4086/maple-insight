import type { CharacterResponse } from '../model/types';

/**
 * 백엔드 없이 화면을 확인하기 위한 샘플 응답을 불러옵니다.
 * 샘플은 별도 청크로 분리되어 샘플 모드에서만 내려받습니다.
 */
export async function loadSampleCharacter(): Promise<CharacterResponse> {
  const sample = await import('./mock/character-response.json');

  return sample.default as unknown as CharacterResponse;
}
