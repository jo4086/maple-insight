export const ExpBar = ({ level, expRate }: { level: number; expRate: string }) => {
  const rate = Math.max(0, Math.min(100, Number.parseFloat(expRate) || 0));

  return (
    <div className="w-full">
      <div className="flex justify-between text-caption text-app-muted">
        <span>Lv. {level}</span>
        <span className="font-mono">{rate.toFixed(3)}%</span>
      </div>
      <div
        className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-app-surface-2"
        role="progressbar"
        aria-valuenow={rate}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="경험치"
      >
        <div className="h-full rounded-full bg-gradient-to-r from-app-accent to-app-accent-hover" style={{ width: `${rate}%` }} />
      </div>
    </div>
  );
};
