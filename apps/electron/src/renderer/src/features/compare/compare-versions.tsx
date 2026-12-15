import { Link2 } from 'lucide-react'

import type { VersionColumn } from './version-columns'

export function VersionLabel({ column }: { column: VersionColumn }): React.JSX.Element {
  return (
    <span className="inline-flex items-center gap-1 font-mono text-caption text-app-muted">
      {column.version}
      {column.current && (
        <span aria-label="현재 버전" className="text-app-accent" role="img" title="현재 버전">
          <Link2 aria-hidden="true" size={12} />
        </span>
      )}
    </span>
  )
}
