import { useState } from 'react'

import { formatKoreanExp, requiredExp } from '@maple/simulator/level-exp'
import {
  monsterParkDungeonFor,
  monsterParkDungeons,
  monsterParkReward,
  type MonsterParkDay
} from '@maple/simulator/monster-park'

import { pct, resultText, tableClass } from './exp-format'
import { ExpInputs } from './ExpInputs'

const days: { id: MonsterParkDay; label: string }[] = [
  { id: 'weekday', label: '평일' },
  { id: 'sunday', label: '일요일 (+50%)' },
  { id: 'special-sunday', label: '스페셜 선데이 (+300%)' }
]

/**
 * 몬스터파크 퇴장 경험치(사용자 요청 2027-01-01). 던전 기본(고정) 경험치 × (1 + 일요일 0.5 + 스페셜 2.5 + 이벤트 n%).
 * 던전 경험치 표는 아직 아르테리아만 있어, 값을 직접 넣을 수도 있다.
 */
export function MonsterParkTable() {
  const [level, setLevel] = useState(280)
  const [percent, setPercent] = useState(0)
  const [bonus, setBonus] = useState(0)
  const [baseExp, setBaseExp] = useState(String(monsterParkDungeonFor(280)?.exp ?? ''))
  // 레벨을 바꾸면 그 레벨 구간의 지역을 고른다(직접 고른 지역은 다음 레벨 변경 때 바뀐다).
  const changeLevel = (next: number) => {
    setLevel(next)
    const dungeon = monsterParkDungeonFor(next)
    if (dungeon) setBaseExp(String(dungeon.exp))
  }
  const exp = /^\d{1,20}$/.test(baseExp) ? BigInt(baseExp) : null
  const valid =
    exp !== null && exp > 0n && requiredExp(level) !== undefined && percent >= 0 && percent < 100
  return (
    <section className="grid gap-3">
      <h2 className="text-body font-semibold">몬스터파크 퇴장 경험치</h2>
      <ExpInputs
        level={level}
        percent={percent}
        bonus={bonus}
        bonusLabel="이벤트 버프 %"
        onLevel={changeLevel}
        onPercent={setPercent}
        onBonus={setBonus}
      >
        <label className="grid gap-1">
          <span className="text-caption text-app-muted">던전 기본 경험치</span>
          <span className="flex gap-2">
            <select
              className="field-input w-48"
              aria-label="던전"
              value={monsterParkDungeons.find((d) => String(d.exp) === baseExp)?.name ?? ''}
              onChange={(e) => {
                const dungeon = monsterParkDungeons.find((d) => d.name === e.target.value)
                if (dungeon) setBaseExp(String(dungeon.exp))
              }}
            >
              <option value="">직접 입력</option>
              {monsterParkDungeons.map((d) => (
                <option key={d.name} value={d.name}>
                  {d.name} ({d.minLevel}~{d.maxLevel})
                </option>
              ))}
            </select>
            <input
              className="field-input w-44"
              aria-label="던전 기본 경험치"
              inputMode="numeric"
              value={baseExp}
              onChange={(e) => setBaseExp(e.target.value.replace(/[^\d]/g, ''))}
            />
          </span>
        </label>
      </ExpInputs>
      {!valid ? (
        <p className="text-small text-app-muted">
          레벨(1~349), 현재 경험치(0 이상 100 미만), 던전 기본 경험치를 확인하세요.
        </p>
      ) : (
        <table className={tableClass + ' max-w-4xl'}>
          <thead className="bg-app-surface-2 text-caption text-app-muted">
            <tr>
              <th className="w-48">요일</th>
              <th>배수</th>
              <th>얻는 경험치</th>
              <th>얻는 %</th>
              <th>결과</th>
            </tr>
          </thead>
          <tbody>
            {days.map((day) => {
              const r = monsterParkReward({
                level,
                percent,
                baseExp: exp,
                day: day.id,
                eventBonus: bonus
              })
              return (
                <tr key={day.id}>
                  <td className="text-left font-semibold">{day.label}</td>
                  <td>× {r.multiplier}</td>
                  <td title={Math.round(r.exp).toLocaleString('ko-KR')}>
                    {formatKoreanExp(r.exp)}
                  </td>
                  <td className="text-app-accent">+{pct(r.gain)}</td>
                  <td>{resultText(level, r)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      <p className="text-caption text-app-muted">
        배수 = 1 + 일요일 0.5 + 스페셜 선데이 2.5(일요일 증가와 함께 받아 총 +300%) + 이벤트 버프
        n/100. 던전 기본 경험치는 클라이언트 데이터에 없어 알려 준 값만 목록에 있습니다(지금은
        아르테리아).
      </p>
    </section>
  )
}
