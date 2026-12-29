import { useNavigate } from 'react-router'

import { useWorkspace } from '../app/WorkspaceContext'
import { CompareView } from '../features/compare/CompareView'
import { VersionPreviewView } from '../features/compare/VersionPreviewView'
import { Dashboard } from '../features/dashboard/Dashboard'
import { VersionedDataView } from '../features/data-management/VersionedDataView'
import { JobDataView } from '../features/jobs/JobDataView'
import { JobEditView } from '../features/jobs/JobEditView'
import type { View } from '../features/navigation/model'
import { OperationsView } from '../features/operations/OperationsView'
import { SkillCommonView } from '../features/skills/SkillCommonView'
import { SkillCoresView } from '../features/skills/SkillCoresView'
import { SkillGroupsView } from '../features/skills/SkillGroupsView'
import { SkillLinksView } from '../features/skills/SkillLinksView'
import { SkillListView } from '../features/skills/SkillListView'
import { SkillStatsView } from '../features/skills/SkillStatsView'
import { UploadView } from '../features/upload/UploadView'
import { VersionListView } from '../features/version/VersionListView'
import { Wcr2Panel } from '../features/wcr2/Wcr2Panel'
import { viewPaths } from '../routes/paths'

export function DashboardPage(): React.JSX.Element {
  const { version } = useWorkspace()
  const navigate = useNavigate()
  return <Dashboard {...version} onNavigate={(view: View) => navigate(viewPaths[view])} />
}

export function UploadPage(): React.JSX.Element {
  const { dataImport, wcr2 } = useWorkspace()
  return (
    <>
      <Wcr2Panel {...wcr2} />
      <UploadView
        directory={dataImport.directory}
        isConverting={dataImport.activeConversionId !== null}
        conversionProgress={dataImport.conversionProgress}
        conversionResult={dataImport.conversionResult}
        targetVersion={dataImport.targetVersion}
        releasedOn={dataImport.releasedOn}
        onReleasedOnChange={dataImport.setReleasedOn}
        clientVersion={dataImport.clientVersion}
        isExportingClient={dataImport.isExportingClient}
        clientExportProgress={dataImport.clientExportProgress}
        onExportFromClient={() => void dataImport.exportFromClient()}
        onExportFromPath={(folder, version) =>
          void dataImport.exportFromClient({ folder, version })
        }
        registration={dataImport.registration}
        onRetry={dataImport.retry}
        onConvert={dataImport.convert}
        onCancelConversion={dataImport.cancel}
      />
    </>
  )
}

export function VersionPreviewPage(): React.JSX.Element {
  const { version } = useWorkspace()
  return <VersionPreviewView {...version} />
}

export function VersionListPage(): React.JSX.Element {
  const navigate = useNavigate()
  const { version, versionActions } = useWorkspace()
  return (
    <VersionListView
      onPreview={(value) =>
        navigate(viewPaths['version-preview'] + '?' + new URLSearchParams({ version: value }))
      }
      currentVersion={version.currentVersion}
      registeredVersions={version.registeredVersions}
      versionStatus={version.versionStatus}
      onUpdateReleasedOn={versionActions.updateReleasedOn}
      onCopyVersion={versionActions.copy}
      onDeleteVersion={versionActions.remove}
    />
  )
}

export function VersionedDataPage({ kind }: { kind: 'equipment' | 'class' }): React.JSX.Element {
  const { version } = useWorkspace()
  return (
    <VersionedDataView
      kind={kind}
      versions={version.versions}
      currentVersion={version.currentVersion}
      onCurrentVersionChange={version.changeCurrentVersion}
    />
  )
}

export function JobDataPage(): React.JSX.Element {
  const { version } = useWorkspace()
  return <JobDataView version={version.currentVersion} versions={version.versions} />
}

export function JobEditPage(): React.JSX.Element {
  const { version } = useWorkspace()
  return <JobEditView version={version.currentVersion} />
}

export function SkillGroupsPage(): React.JSX.Element {
  const { version } = useWorkspace()
  return <SkillGroupsView key={version.currentVersion} version={version.currentVersion} />
}

export function SkillCoresPage(): React.JSX.Element {
  const { version } = useWorkspace()
  return <SkillCoresView key={version.currentVersion} version={version.currentVersion} />
}

export function SkillLinksPage(): React.JSX.Element {
  const { version } = useWorkspace()
  return <SkillLinksView key={version.currentVersion} version={version.currentVersion} />
}

export function SkillCommonPage(): React.JSX.Element {
  const { version } = useWorkspace()
  return <SkillCommonView key={version.currentVersion} version={version.currentVersion} />
}

export function SkillListPage(): React.JSX.Element {
  const { version } = useWorkspace()
  return <SkillListView key={version.currentVersion} version={version.currentVersion} />
}

export function OperationsPage(): React.JSX.Element {
  const { version, validation } = useWorkspace()
  return (
    <OperationsView
      currentVersion={version.currentVersion}
      isValidating={validation.activeValidationId !== null}
      activeValidationVersion={validation.activeValidationVersion}
      validationProgress={validation.validationProgress}
      validationResult={validation.validationResult}
      onValidate={validation.validate}
      onCancelValidation={validation.cancel}
      onUpdateWarning={validation.updateWarning}
    />
  )
}

export function ComparePage({ view }: { view: View }): React.JSX.Element {
  const { version } = useWorkspace()
  return (
    <div className="h-full" hidden={view !== 'compare'}>
      <CompareView {...version} />
    </div>
  )
}
export function SkillStatsPage(): React.JSX.Element {
  const { version } = useWorkspace()
  return <SkillStatsView key={version.currentVersion} version={version.currentVersion} />
}
