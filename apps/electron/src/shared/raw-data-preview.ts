import type { RawDataValue } from './raw-data-diff'

export const pageSize = 10
export type PreviewRequest = {
  version: string
  filename: string
  query: string
  page: number
  pageSize: number
}
export type PreviewPage = { total: number; page: number; items: RawDataValue[] }
export type ListPreviewFiles = (request: { version: string }) => Promise<string[]>
export type ReadPreview = (request: PreviewRequest) => Promise<PreviewPage>
