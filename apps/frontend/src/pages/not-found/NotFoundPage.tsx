import { Link } from 'react-router-dom';

import { StatusMessage } from '@/shared/ui/StatusMessage';

export const NotFoundPage = () => {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <StatusMessage
        title="404 · 페이지를 찾을 수 없습니다"
        description={
          <Link to="/" className="text-app-accent underline underline-offset-4">
            홈으로 이동
          </Link>
        }
      />
    </div>
  );
};
