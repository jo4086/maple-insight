import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

import { DEFAULT_LAYOUT_VARIANT, isLayoutVariant, type LayoutVariant } from '../layouts/layoutVariants';

/** 캐릭터 화면의 URL 상태(닉네임, 샘플 모드, 레이아웃)를 읽고 바꿉니다. */
export function useCharacterParams() {
  const [searchParams, setSearchParams] = useSearchParams();

  const nick = searchParams.get('nick')?.trim() ?? '';
  const isSample = searchParams.get('sample') === '1';
  const layoutParam = searchParams.get('layout');
  const layout: LayoutVariant = isLayoutVariant(layoutParam) ? layoutParam : DEFAULT_LAYOUT_VARIANT;

  const setLayout = useCallback(
    (next: LayoutVariant) => {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          params.set('layout', next);
          return params;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  return { nick, isSample, layout, setLayout };
}
