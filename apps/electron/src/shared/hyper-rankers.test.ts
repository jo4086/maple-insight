import { expect, it } from 'vitest'

import { rankingClassOf, summarize, topSkills } from './hyper-rankers'

it('앱 직업 이름을 랭킹 class 값으로 바꾼다', () => {
  expect(rankingClassOf('히어로')).toBe('전사-히어로')
  expect(rankingClassOf('아크메이지(불,독)')).toBe('마법사-아크메이지(불,독)')
  expect(rankingClassOf('아란')).toBe('아란-전체 전직')
  expect(rankingClassOf('제로')).toBe('초월자-전체 전직')
  expect(rankingClassOf('키네시스')).toBe('프렌즈 월드-키네시스')
  // 1.2.422 직업 48개가 모두 맞춰진다
  const names =
    '히어로 팔라딘 다크나이트 아크메이지(불,독) 아크메이지(썬,콜) 비숍 보우마스터 신궁 패스파인더 나이트로드 섀도어 듀얼블레이더 바이퍼 캡틴 캐논마스터 소울마스터 플레임위자드 윈드브레이커 나이트워커 스트라이커 아란 에반 메르세데스 팬텀 은월 루미너스 데몬슬레이어 데몬어벤져 배틀메이지 와일드헌터 메카닉 제논 블래스터 미하일 카이저 카인 카데나 엔젤릭버스터 제로 키네시스 아델 일리움 칼리 아크 렌 라라 호영 레테'.split(
      ' '
    )
  expect(names.filter((name) => !rankingClassOf(name))).toEqual([])
  // 최종 직업만 쓴다: 검사 · 파이터 같은 1~3차 값으로 바뀌는 직업이 없다
  const lower = [
    '검사',
    '파이터',
    '페이지',
    '크루세이더',
    '나이트',
    '매지션',
    '헌터',
    '로그',
    '세미듀어러'
  ]
  expect(names.map(rankingClassOf).filter((v) => lower.some((l) => v?.endsWith('-' + l)))).toEqual(
    []
  )
})

it('투자 인원을 세고 상위 5개를 고른다', () => {
  const store = {
    classes: {
      '전사-히어로': {
        a: { ocid: '1', rank: 1, date: '', fetchedAt: '', skills: ['A', 'B', 'C'] },
        b: { ocid: '2', rank: 2, date: '', fetchedAt: '', skills: ['A', 'B', 'D', 'E', 'F'] }
      }
    }
  }
  const summary = summarize(store, '전사-히어로')
  expect(summary.total).toBe(2)
  expect(summary.counts.A).toBe(2)
  expect(topSkills(summary)).toEqual(['A', 'B', 'C', 'D', 'E'])
})
