import type { CharacterHyperStat } from '@maple/contracts';

export const HyperStatList = ({ hyperStat }: { hyperStat: CharacterHyperStat }) => {
  const preset = hyperStat.presets.find((item) => item.no === hyperStat.usePresetNo) ?? hyperStat.presets[0];
  const items = preset?.items.filter((item) => item.level > 0) ?? [];

  if (items.length === 0) return <p className="muted-text">투자한 하이퍼 스탯이 없습니다.</p>;

  return (
    <div>
      <p className="mb-2 text-caption text-app-muted">
        프리셋 {preset?.no} · 남은 포인트 {preset?.remainPoint ?? 0}
      </p>
      <ul className="flex flex-col">
        {items.map((item) => (
          <li key={item.type} className="stat-row">
            <span className="stat-label">
              {item.type} <span className="font-mono text-app-accent">Lv.{item.level}</span>
            </span>
            <span className="stat-value text-app-muted">{item.increase}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};
