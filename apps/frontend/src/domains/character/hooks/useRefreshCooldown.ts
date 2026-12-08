import { useCallback, useEffect, useState } from 'react';

const DEFAULT_COOLDOWN_MS = 60_000;

/**
 * 외부 API 호출 한도를 지키기 위해 새로고침 뒤 일정 시간 동안 다시 누르지 못하게 합니다.
 */
export function useRefreshCooldown(refresh: () => Promise<unknown>, cooldownMs: number = DEFAULT_COOLDOWN_MS) {
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);

  useEffect(() => {
    if (cooldownUntil === null) return;

    const timeoutId = window.setTimeout(() => setCooldownUntil(null), Math.max(0, cooldownUntil - Date.now()));

    return () => window.clearTimeout(timeoutId);
  }, [cooldownUntil]);

  const isCoolingDown = cooldownUntil !== null;

  const triggerRefresh = useCallback(async () => {
    if (isRefreshing || isCoolingDown) return;

    setIsRefreshing(true);
    setCooldownUntil(Date.now() + cooldownMs);

    try {
      await refresh();
    } finally {
      setIsRefreshing(false);
    }
  }, [cooldownMs, isCoolingDown, isRefreshing, refresh]);

  return { triggerRefresh, isRefreshing, isRefreshDisabled: isRefreshing || isCoolingDown };
}
