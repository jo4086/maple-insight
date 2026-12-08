import type { RouteObject } from 'react-router-dom';

import { AdminLayout } from '@/layouts/AdminLayout';
import { RootLayout } from '@/layouts/RootLayout';
import { AdminHome, AdminImportDetail, AdminImportNew, AdminImports } from '@/pages/admin';
import { CharacterPage } from '@/pages/character/CharacterPage';
import { HomePage } from '@/pages/home/HomePage';
import { LoginPage } from '@/pages/login/LoginPage';
import { NotFoundPage } from '@/pages/not-found/NotFoundPage';

const isAdminEnabled = import.meta.env.VITE_ENABLE_ADMIN === 'true';

const adminRoutes: RouteObject[] = [
  {
    element: <AdminLayout />,
    children: [
      { element: <AdminHome />, path: '/admin' },
      { element: <AdminImports />, path: '/admin/imports' },
      { element: <AdminImportNew />, path: '/admin/imports/new' },
      { element: <AdminImportDetail />, path: '/admin/imports/:importId' },
    ],
  },
];

const routes: RouteObject[] = [
  {
    element: <RootLayout />,
    children: [
      { element: <HomePage />, path: '/' },
      { element: <CharacterPage />, path: '/character' },
      { element: <LoginPage />, path: '/login' },
      ...(isAdminEnabled ? adminRoutes : []),
      { element: <NotFoundPage />, path: '*' },
    ],
  },
];

export default routes;
