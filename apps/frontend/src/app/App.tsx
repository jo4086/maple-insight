import { AppProviders } from './AppProviders';

import { AppRoutes } from '@/router';

export const App = () => {
  return (
    <AppProviders>
      <AppRoutes />
    </AppProviders>
  );
};
