import { DashboardLayout } from './DashboardLayout';
import { HudLayout } from './HudLayout';
import { HybridLayout } from './HybridLayout';
import type { LayoutVariant } from './layoutVariants';
import type { CharacterLayoutProps } from './types';
import { WorkspaceLayout } from './WorkspaceLayout';

const LAYOUT_COMPONENTS = {
  hybrid: HybridLayout,
  dashboard: DashboardLayout,
  hud: HudLayout,
  workspace: WorkspaceLayout,
} satisfies Record<LayoutVariant, (props: CharacterLayoutProps) => React.ReactNode>;

export const CharacterLayout = ({ variant, ...props }: CharacterLayoutProps & { variant: LayoutVariant }) => {
  const Layout = LAYOUT_COMPONENTS[variant];

  return <Layout {...props} />;
};
