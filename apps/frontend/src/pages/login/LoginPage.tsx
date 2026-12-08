import { Link } from 'react-router-dom';

import { StatusMessage } from '@/shared/ui/StatusMessage';

/** 로그인은 현재 홈 화면의 API Key 모달로 진행합니다. 별도 페이지는 준비 중입니다. */
export const LoginPage = () => {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <StatusMessage
        title="로그인 페이지 준비 중"
        description={
          <Link to="/" className="text-app-accent underline underline-offset-4">
            홈에서 로그인하기
          </Link>
        }
      />
    </div>
  );
};
