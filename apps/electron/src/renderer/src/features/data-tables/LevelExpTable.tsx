import { Fragment } from 'react'

import { cumulativeExp, formatKoreanExp, levelRequiredExp } from '@maple/simulator/level-exp'

import { tableClass } from './exp-format'

const rows = levelRequiredExp.map((need, index) => ({
  level: index + 1,
  need,
  total: cumulativeExp(index + 2)
}))
const bands = [...new Set(rows.map((r) => Math.floor(r.level / 10) * 10))]

/** 레벨별 필요 경험치(1 → 2 ~ 349 → 350). 출처: 사용자 제공 표(packages/simulator/docs/level-exp-table.md) */
export function LevelExpTable() {
  return (
    <section className="grid gap-3">
      <h2 className="text-body font-semibold">레벨별 필요 경험치</h2>
      <table className={tableClass + ' max-w-5xl'}>
        <thead className="sticky top-0 bg-app-surface-2 text-caption text-app-muted">
          <tr>
            <th className="w-32">레벨</th>
            <th>필요 경험치</th>
            <th className="w-40">줄여 쓰기</th>
            <th>누적 경험치</th>
          </tr>
        </thead>
        <tbody>
          {bands.map((band) => (
            <Fragment key={band}>
              <tr>
                <td colSpan={4} className="bg-app-surface-2 text-left text-caption text-app-muted">
                  Lv.{Math.max(1, band)} ~ {band + 9}
                </td>
              </tr>
              {rows
                .filter((r) => r.level >= band && r.level < band + 10)
                .map((r) => (
                  <tr key={r.level}>
                    <td>
                      {r.level} → {r.level + 1}
                    </td>
                    <td className="text-right">{r.need.toLocaleString('ko-KR')}</td>
                    <td>{formatKoreanExp(r.need)}</td>
                    <td className="text-right">{r.total.toLocaleString('ko-KR')}</td>
                  </tr>
                ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </section>
  )
}
