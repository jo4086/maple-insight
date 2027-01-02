import type { View } from '../features/navigation/model'

export const viewPaths: Record<View, string> = {
  overview: '/',
  upload: '/upload',
  'version-list': '/version-list',
  compare: '/compare',
  'version-preview': '/version-preview',
  'equipment-info': '/equipment/info',
  class: '/class',
  'class-editor': '/class/editor',
  'skill-list': '/skill',
  'skill-groups': '/skill-groups',
  'skill-cores': '/skill/cores',
  'skill-links': '/skill/links',
  'skill-common': '/skill/common',
  'skill-stats': '/skill/stats',
  'patch-view': '/skill/patch',
  'patch-tooltips': '/skill/patch-tooltips',
  'skill-editor': '/skill/editor',
  news: '/news',
  'nexon-character': '/nexon/character',
  'nexon-docs': '/nexon/docs',
  'nexon-changes': '/nexon/changes',
  'data-tables': '/data-tables',
  operations: '/operations'
}

export function viewFromPath(pathname: string): View {
  if (pathname === '/class/editor' || pathname.startsWith('/class/edit/')) return 'class-editor'
  return (Object.entries(viewPaths).find(([, path]) => path === pathname)?.[0] ??
    'overview') as View
}
