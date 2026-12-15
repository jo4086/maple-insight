import type { JobEditorDraftInput } from '../../../../shared/job-editor-drafts'

export function scheduleJobEditorTempSave(
  api: Pick<typeof window.api, 'writeJobEditorDraft'>,
  input: JobEditorDraftInput,
  onStart: () => void,
  onSaved: () => void,
  onError: (error: unknown) => void
): () => void {
  let active = true
  const timer = setTimeout(() => {
    onStart()
    void api.writeJobEditorDraft(input).then(
      () => {
        if (active) onSaved()
      },
      (error: unknown) => {
        if (active) onError(error)
      }
    )
  }, 700)
  return () => {
    active = false
    clearTimeout(timer)
  }
}
