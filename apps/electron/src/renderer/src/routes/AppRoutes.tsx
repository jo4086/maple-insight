import { Navigate, useRoutes, type RouteObject } from 'react-router'

import { CompareGroupingMock } from '../features/compare/CompareGroupingMock'
import { EquipmentBrowser } from '../features/equipment/browser/EquipmentBrowser'
import { NewsView } from '../features/news/NewsView'
import { CharacterSearch, ApiDocs } from '../features/nexon/CharacterSearch'
import { PatchTooltipsView } from '../features/patch-tooltips/PatchTooltipsView'
import { PatchView } from '../features/patch-view/PatchView'
import { WorkspaceLayout } from '../layouts/WorkspaceLayout'
import {
  DashboardPage,
  JobDataPage,
  JobEditPage,
  OperationsPage,
  SkillListPage,
  SkillGroupsPage,
  SkillCoresPage,
  SkillLinksPage,
  SkillCommonPage,
  SkillStatsPage,
  UploadPage,
  VersionedDataPage,
  VersionPreviewPage,
  VersionListPage
} from '../pages/WorkspacePages'

const routes: RouteObject[] = [
  {
    element: <WorkspaceLayout />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'upload', element: <UploadPage /> },
      { path: 'version-list', element: <VersionListPage /> },
      { path: 'compare', element: null },
      { path: 'version-preview', element: <VersionPreviewPage /> },
      { path: 'compare-mock', element: <CompareGroupingMock /> },
      { path: 'compare-results', element: <Navigate replace to="/compare" /> },
      { path: 'equipment/info', element: <EquipmentBrowser /> },
      { path: 'equipment', element: <VersionedDataPage kind="equipment" /> },
      { path: 'class', element: <JobDataPage /> },
      { path: 'class/editor', element: <JobEditPage /> },
      { path: 'class/edit/:jobId', element: <JobEditPage /> },
      { path: 'skill', element: <SkillListPage /> },
      { path: 'skill-groups', element: <SkillGroupsPage /> },
      { path: 'skill/cores', element: <SkillCoresPage /> },
      // 5차 · 6차 스킬은 코어 점검 한 페이지로 합쳤다(2026-12-24).
      { path: 'skill/fifth', element: <Navigate replace to="/skill/cores" /> },
      { path: 'skill/sixth', element: <Navigate replace to="/skill/cores" /> },
      { path: 'skill/links', element: <SkillLinksPage /> },
      { path: 'skill/common', element: <SkillCommonPage /> },
      { path: 'skill/stats', element: <SkillStatsPage /> },
      { path: 'skill/patch', element: <PatchView /> },
      { path: 'skill/patch-tooltips', element: <PatchTooltipsView /> },
      { path: 'skill/editor', element: null },
      { path: 'operations', element: <OperationsPage /> },
      { path: 'news', element: <NewsView /> },
      { path: 'nexon/character', element: <CharacterSearch /> },
      { path: 'nexon/docs', element: <ApiDocs /> },
      { path: '*', element: <DashboardPage /> }
    ]
  }
]

export function AppRoutes(): React.JSX.Element | null {
  return useRoutes(routes)
}
