export const LAYOUT_VARIANTS = [
  { id: 'hybrid', label: '혼합형' },
  { id: 'dashboard', label: '대시보드' },
  { id: 'hud', label: '게임 HUD' },
  { id: 'workspace', label: '3분할' },
] as const;

export type LayoutVariant = (typeof LAYOUT_VARIANTS)[number]['id'];

export const DEFAULT_LAYOUT_VARIANT: LayoutVariant = 'hybrid';

export function isLayoutVariant(value: string | null): value is LayoutVariant {
  return LAYOUT_VARIANTS.some((variant) => variant.id === value);
}
