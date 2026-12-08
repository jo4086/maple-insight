import { Outlet } from 'react-router-dom';

/** 관리자 화면은 기존 밝은 테마로 작성되어 있어 별도 배경을 유지합니다. */
export const AdminLayout = () => {
  return (
    <div className="min-h-dvh bg-gray-50 text-gray-900">
      <Outlet />
    </div>
  );
};
