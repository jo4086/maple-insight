/** seotbeo WzComparerR2(위컴알) 릴리스. 태그는 `m` + 연월일 6자리 + 일련번호 2자리다(예: m26111600). */
export type Wcr2Release = {
  tag: string
  publishedAt: string
  url: string
  assetName: string
  assetUrl: string
  assetSize: number
  /** GitHub가 주는 `sha256:<hex>`. 없으면 null */
  assetDigest: string | null
}

export type Wcr2Status = {
  /** GitHub 최신 릴리스. 조회에 실패하면 null이고 이유는 releaseError에 있다. */
  latest: Wcr2Release | null
  releaseError: string | null
  /** 추출기가 지금 쓰는 DLL 버전(`tools/maple-skill-extractor/lib/ACTIVE`). 설치본처럼 알 수 없으면 null */
  extractorVersion: string | null
  /** 위컴알 설치 폴더 */
  installDir: string
  /** 설치된 위컴알 버전. 폴더가 없으면 'missing', DLL이 알려진 버전과 맞지 않으면 null */
  installedVersion: string | 'missing' | null
  extractorUpdateAvailable: boolean
  installUpdateAvailable: boolean
  /** 개발 모드에서만 추출기를 다시 빌드할 수 있어 업데이트를 지원한다. */
  updateSupported: boolean
  /** 개발 실행에서 추출기 빌드 결과물이 소스·DLL보다 오래됨. 다음 추출 때 다시 빌드한다. */
  extractorBuildStale: boolean
}

export type Wcr2UpdatePhase =
  'downloading' | 'extracting' | 'building' | 'verifying' | 'installing' | 'activating'

export type Wcr2UpdateProgress = {
  tag: string
  phase: Wcr2UpdatePhase
  /** downloading 단계에서만 의미가 있다. */
  receivedBytes: number
  totalBytes: number
}

export type Wcr2UpdateResult = {
  tag: string
  /** 위컴알 설치 폴더에 새 파일을 덮어썼는지 */
  installed: boolean
  /** 추출기 사용 버전을 새 버전으로 바꿨는지 */
  activated: boolean
  /** 새 DLL로 만든 CSV가 이전 DLL 결과와 같은지. 비교하지 못했으면 null */
  identicalToPrevious: boolean | null
  summary: { jobs: number; skills: number; levels: number }
  previousSummary: { jobs: number; skills: number; levels: number } | null
  /** 사용자에게 보여 줄 추가 안내 (예: tools 변경 커밋 필요) */
  notes: string[]
}
