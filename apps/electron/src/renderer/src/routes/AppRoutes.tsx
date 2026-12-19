import { Navigate, useRoutes, type RouteObject } from 'react-router'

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
      { path: 'compare-results', element: <Navigate replace to="/compare" /> },
      { path: 'equipment', element: <VersionedDataPage kind="equipment" /> },
      { path: 'class', element: <JobDataPage /> },
      { path: 'class/editor', element: <JobEditPage /> },
      { path: 'class/edit/:jobId', element: <JobEditPage /> },
      { path: 'skill', element: <SkillListPage /> },
      { path: 'skill-groups', element: <SkillGroupsPage /> },
      { path: 'skill/fifth', element: <SkillCoresPage tier="fifth" /> },
      { path: 'skill/sixth', element: <SkillCoresPage tier="sixth" /> },
      { path: 'skill/links', element: <SkillLinksPage /> },
      { path: 'skill/common', element: <SkillCommonPage /> },
      { path: 'skill/editor', element: null },
      { path: 'operations', element: <OperationsPage /> },
      { path: '*', element: <DashboardPage /> }
    ]
  }
]

export function AppRoutes(): React.JSX.Element | null {
  return useRoutes(routes)
}
