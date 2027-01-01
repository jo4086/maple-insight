/** 레벨 · 현재 % · 증가 % 입력(에픽 던전 · 몬스터파크 공용) */
export function ExpInputs({
  level,
  percent,
  bonus,
  bonusLabel,
  onLevel,
  onPercent,
  onBonus,
  children
}: {
  level: number
  percent: number
  bonus: number
  bonusLabel: string
  onLevel: (value: number) => void
  onPercent: (value: number) => void
  onBonus: (value: number) => void
  children?: React.ReactNode
}) {
  return (
    <div className="flex flex-wrap items-end gap-3 text-small">
      <label className="grid gap-1">
        <span className="text-caption text-app-muted">레벨</span>
        <input
          className="field-input w-24"
          type="number"
          min={1}
          max={349}
          value={level}
          onChange={(e) => onLevel(Number(e.target.value))}
        />
      </label>
      <label className="grid gap-1">
        <span className="text-caption text-app-muted">현재 경험치 %</span>
        <input
          className="field-input w-28"
          type="number"
          min={0}
          max={99.999}
          step={0.001}
          value={percent}
          onChange={(e) => onPercent(Number(e.target.value))}
        />
      </label>
      {children}
      <label className="grid gap-1">
        <span className="text-caption text-app-muted">{bonusLabel}</span>
        <input
          className="field-input w-28"
          type="number"
          min={0}
          value={bonus}
          onChange={(e) => onBonus(Number(e.target.value))}
        />
      </label>
    </div>
  )
}
