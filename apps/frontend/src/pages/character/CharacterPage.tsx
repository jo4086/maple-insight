import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

import {
  CharacterLayout,
  CharacterToolbar,
  useCharacterParams,
  useCharacterQuery,
  useEquipmentSelection,
  useRefreshCooldown,
  type CharacterResponse,
  type LayoutVariant,
} from '@/domains/character';
import { BrandLink } from '@/shared/ui/BrandLink';
import { LoadingOverlay } from '@/shared/ui/LoadingOverlay';
import { StatusMessage } from '@/shared/ui/StatusMessage';

const StatusScreen = ({ toolbar, children }: { toolbar: ReactNode; children: ReactNode }) => {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex min-h-header flex-wrap py-2 shrink-0 items-center gap-4 border-b border-app-border px-4 md:px-6">
        <BrandLink />
        {toolbar}
      </header>
      <main className="flex flex-1 items-center justify-center">{children}</main>
    </div>
  );
};

/** 장비 선택 상태는 데이터가 있을 때만 만들 수 있어 별도 컴포넌트로 나눴습니다. */
const CharacterContent = ({ data, toolbar, variant }: { data: CharacterResponse; toolbar: ReactNode; variant: LayoutVariant }) => {
  const selection = useEquipmentSelection(data.equipment);

  return <CharacterLayout variant={variant} data={data} selection={selection} toolbar={toolbar} />;
};

export const CharacterPage = () => {
  const { nick, isSample, layout, setLayout } = useCharacterParams();
  const { data, isPending, isError, error, isFetching, refetch } = useCharacterQuery({ nick, isSample });
  const { triggerRefresh, isRefreshing, isRefreshDisabled } = useRefreshCooldown(refetch);

  const toolbar = (
    <CharacterToolbar
      layout={layout}
      onLayoutChange={setLayout}
      onRefresh={data && !isSample ? () => void triggerRefresh() : undefined}
      isRefreshing={isRefreshing}
      isRefreshDisabled={isRefreshDisabled}
    />
  );

  if (!nick && !isSample) {
    return (
      <StatusScreen toolbar={toolbar}>
        <StatusMessage
          title="검색할 캐릭터 닉네임을 입력하세요"
          description={
            <>
              백엔드 없이 화면만 확인하려면{' '}
              <Link to="/character?sample=1" className="text-app-accent underline underline-offset-4">
                샘플 캐릭터
              </Link>
              를 열어 보세요.
            </>
          }
        />
      </StatusScreen>
    );
  }

  if (isError && !data) {
    return (
      <StatusScreen toolbar={toolbar}>
        <StatusMessage tone="error" title="캐릭터 정보를 불러오지 못했습니다" description={error.message} />
      </StatusScreen>
    );
  }

  if (isPending || !data) {
    return (
      <StatusScreen toolbar={toolbar}>
        <StatusMessage tone="loading" title="캐릭터 정보를 조회하는 중입니다" />
      </StatusScreen>
    );
  }

  return (
    <>
      <CharacterContent data={data} toolbar={toolbar} variant={layout} />
      {isFetching && !isRefreshing && <LoadingOverlay label="캐릭터 정보를 불러오는 중..." />}
    </>
  );
};
