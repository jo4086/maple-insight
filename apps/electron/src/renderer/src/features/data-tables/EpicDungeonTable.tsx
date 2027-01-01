import { Fragment, useState } from 'react'

import {
  epicDungeons,
  epicReward,
  type EpicDungeonId,
  type EpicRewardMode
} from '@maple/simulator/epic-dungeon'
import { formatKoreanExp } from '@maple/simulator/level-exp'

import { PageTabs } from '../../shared/ui/page'

import { pct, resultText, tableClass } from './exp-format'
import { ExpInputs } from './ExpInputs'

const modes: { id: EpicRewardMode; label: string }[] = [
  { id: 'base', label: '기본' },
  { id: 'x4', label: '4배' },
  { id: 'x8', label: '8배' }
]

export function EpicDungeonTable() {
  const [level, setLevel] = useState(280)
  const [percent, setPercent] = useState(0)
  const [bonus, setBonus] = useState(0)
  const [dungeonId, setDungeonId] = useState<EpicDungeonId>('high-mountain')
  const dungeon = epicDungeons.find((d) => d.id === dungeonId)!
  const available = epicDungeons.filter((d) => d.rows.some((row) => row[0] === level))
  const validPercent = percent >= 0 && percent < 100
  const bands = [...new Set(dungeon.rows.map(([lv]) => Math.floor(lv / 10) * 10))].sort(
    (a, b) => b - a
  )
  return (
    <div className="grid gap-6">
      <section className="grid gap-3">
        <h2 className="text-body font-semibold">경험치 계산</h2>
        <ExpInputs
          level={level}
          percent={percent}
          bonus={bonus}
          bonusLabel="기본 보상 증가 % (이벤트 · 증기 엔진 등)"
          onLevel={setLevel}
          onPercent={setPercent}
          onBonus={setBonus}
        />
        {!available.length || !validPercent ? (
          <p className="text-small text-app-muted">
            {validPercent
              ? `Lv.${level}은 에픽 던전 보상 표(260~299)에 없습니다.`
              : '현재 경험치는 0 이상 100 미만으로 입력하세요.'}
          </p>
        ) : (
          <table className={tableClass + ' max-w-4xl'}>
            <thead className="bg-app-surface-2 text-caption text-app-muted">
              <tr>
                <th className="w-40">던전</th>
                {modes.map((m) => (
                  <th key={m.id}>{m.label} · 얻는 양 · 결과</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {available.map((d) => (
                <tr key={d.id}>
                  <td className="text-left font-semibold">{d.name}</td>
                  {modes.map((m) => {
                    const r = epicReward({ dungeon: d.id, level, percent, mode: m.id, bonus })
                    return (
                      <td key={m.id}>
                        <span className="text-app-accent">+{pct(r.gain)}</span>
                        {r.exp !== undefined && (
                          <span className="block text-caption text-app-muted">
                            {formatKoreanExp(r.exp)}
                          </span>
                        )}
                        <span className="block">{resultText(level, r)}</span>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <section className="grid gap-3">
        <h2 className="text-body font-semibold">
          레벨별 경험치 효율표{' '}
          <span className="text-small font-normal text-app-muted">
            (현재 레벨 필요 경험치 대비 %, 추가% 미반영)
          </span>
        </h2>
        <PageTabs
          name="에픽 던전"
          size="sm"
          active={dungeonId}
          tabs={epicDungeons.map((d) => ({ id: d.id, label: `${d.name} (Lv.${d.minLevel}~)` }))}
          onSelect={(id) => setDungeonId(id as EpicDungeonId)}
        />
        <table className={tableClass + ' max-w-3xl'}>
          <thead className="sticky top-0 bg-app-surface-2 text-caption text-app-muted">
            <tr>
              <th>레벨</th>
              <th>기본</th>
              <th>4배</th>
              <th>8배</th>
            </tr>
          </thead>
          <tbody>
            {bands.map((band) => (
              <Fragment key={band}>
                <tr>
                  <td
                    colSpan={4}
                    className="bg-app-surface-2 text-left text-caption text-app-muted"
                  >
                    Lv.{band} ~ {band + 9}
                  </td>
                </tr>
                {dungeon.rows
                  .filter(([lv]) => lv >= band && lv < band + 10)
                  .sort((a, b) => b[0] - a[0])
                  .map(([lv, base, x4, x8]) => (
                    <tr
                      key={lv}
                      aria-current={lv === level ? 'true' : undefined}
                      className={
                        lv === level ? 'bg-app-accent-bg font-semibold text-app-accent' : ''
                      }
                    >
                      <td>{lv}</td>
                      <td>{base}%</td>
                      <td>{x4}%</td>
                      <td>{x8}%</td>
                    </tr>
                  ))}
              </Fragment>
            ))}
          </tbody>
        </table>
        <p className="text-caption text-app-muted">
          4배 = 기본 × 5, 8배 = 기본 × 9. 얻는 양 = 기본 × (증가% + 100 · 500 · 900) / 100 — 기본
          보상 증가 %는 기본 보상에만 붙습니다. 계산의 기본값은 반올림을 줄이려고 8배 ÷ 9를 씁니다.
          출처: 외부 효율표(클라이언트 데이터에는 보상 표가 없음). 300레벨 이상은 없습니다.
        </p>
      </section>
    </div>
  )
}
