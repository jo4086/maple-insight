import { Outlet } from 'react-router-dom';

/** 화면 전체를 쓰는 페이지들의 바깥 틀입니다. 각 페이지가 자신의 머리글과 배치를 직접 가집니다. */
export const RootLayout = () => {
  return <Outlet />;
};
