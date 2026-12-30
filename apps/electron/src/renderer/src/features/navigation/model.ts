export type View =
  | 'overview'
  | 'upload'
  | 'version-list'
  | 'compare'
  | 'version-preview'
  | 'compare-mock'
  | 'equipment-info'
  | 'equipment'
  | 'class'
  | 'class-editor'
  | 'skill-list'
  | 'skill-groups'
  | 'skill-cores'
  | 'skill-links'
  | 'skill-common'
  | 'skill-stats'
  | 'skill-editor'
  | 'patch-view'
  | 'patch-tooltips'
  | 'operations'
  | 'news'
  | 'nexon-character'
  | 'nexon-docs'

export type NavigationItem =
  | { id: View; label: string; icon: string }
  | { label: string; icon: string; children: { id: View; label: string }[] }

export const navigation: NavigationItem[] = [
  { id: 'overview', label: '대시보드', icon: '01' },
  { id: 'upload', label: '데이터 업로드', icon: '02' },
  {
    label: '버전 관리',
    icon: '03',
    children: [
      { id: 'version-list', label: '리스트' },
      { id: 'compare', label: '비교' },
      { id: 'version-preview', label: '미리보기' },
      // 비교 2단계 시안(테스트 페이지, 2026-12-25). 확정되면 지운다.
      { id: 'compare-mock', label: '비교 시안(테스트)' }
    ]
  },
  {
    label: '장비 데이터',
    icon: '04',
    children: [
      { id: 'equipment-info', label: '장비 정보' },
      { id: 'equipment', label: 'DB' }
    ]
  },
  {
    label: '직업 데이터',
    icon: '05',
    children: [
      { id: 'class', label: '직업 정보' },
      { id: 'class-editor', label: '에디터' }
    ]
  },
  {
    label: '스킬 데이터',
    icon: '06',
    children: [
      { id: 'skill-list', label: '스킬 목록' },
      { id: 'skill-groups', label: '스킬 묶음' },
      { id: 'skill-stats', label: '스킬 수치' },
      { id: 'skill-cores', label: '코어 점검' },
      { id: 'skill-links', label: '링크 스킬' },
      { id: 'skill-common', label: '공용 스킬' },
      { id: 'skill-editor', label: '스킬 에디터' },
      { id: 'patch-view', label: '패치 보기' },
      { id: 'patch-tooltips', label: '패치 툴팁' }
    ]
  },
  { id: 'operations', label: 'DB · 타입 작업', icon: '07' },
  { id: 'news', label: '업데이트 및 소식', icon: '08' },
  {
    label: '넥슨 Open API',
    icon: '09',
    children: [
      { id: 'nexon-character', label: '캐릭터 검색' },
      { id: 'nexon-docs', label: 'API 문서' }
    ]
  }
]
