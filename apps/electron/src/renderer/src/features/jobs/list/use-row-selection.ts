import { useState } from 'react'

import { toggleSelection, toggleVisibleSelection, visibleSelection } from './job-list-model'

const empty = new Set<string>()

export function useRowSelection(version: string, visibleIds: string[]) {
  const [state, setState] = useState({ version, ids: empty })
  if (state.version !== version) setState({ version, ids: empty })
  const ids = state.version === version ? state.ids : empty

  return {
    ids,
    ...visibleSelection(ids, visibleIds),
    toggle: (id: string) =>
      setState((current) => ({ version, ids: toggleSelection(current.ids, id) })),
    toggleAll: () =>
      setState((current) => ({ version, ids: toggleVisibleSelection(current.ids, visibleIds) })),
    clear: () => setState({ version, ids: empty })
  }
}

export type RowSelection = ReturnType<typeof useRowSelection>
