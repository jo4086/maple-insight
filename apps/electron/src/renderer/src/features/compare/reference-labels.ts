import { createContext } from 'react'

import type { Reference } from '../../../../shared/compare-context'

export const ReferenceLabels = createContext<{
  labels: Map<string, string>
  select: (ref: Reference) => void
} | null>(null)
