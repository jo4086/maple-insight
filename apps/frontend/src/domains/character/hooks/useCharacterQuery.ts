import { useQuery } from '@tanstack/react-query';

import { loadSampleCharacter } from '../api/loadSampleCharacter';
import { characterQueryKeys } from '../api/queryKeys';
import { searchCharacter } from '../api/searchCharacter';

type UseCharacterQueryParams = {
  nick: string;
  isSample: boolean;
};

const FIVE_MINUTES = 1000 * 60 * 5;

export function useCharacterQuery({ nick, isSample }: UseCharacterQueryParams) {
  const trimmedNick = nick.trim();

  return useQuery({
    queryKey: isSample ? characterQueryKeys.sample() : characterQueryKeys.search(trimmedNick),
    queryFn: () => (isSample ? loadSampleCharacter() : searchCharacter(trimmedNick)),
    enabled: isSample || trimmedNick.length > 0,
    placeholderData: (previousData) => previousData,
    // 외부 API 호출 한도를 아끼기 위해 실패 시 한 번만 다시 시도합니다.
    retry: 1,
    staleTime: FIVE_MINUTES,
    gcTime: FIVE_MINUTES,
  });
}
