import { useCallback, useEffect, useRef, useState } from "react";

interface PollingState<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  lastUpdated: Date | null;
  refresh: () => void;
}

/**
 * Polls an endpoint on an interval and keeps the last good data on screen
 * while a refresh is in flight, so a dropped request never blanks the map.
 */
export function usePolling<T>(
  fetcher: () => Promise<T>,
  intervalMs: number,
  key: string | number | null = null,
  enabled = true,
): PollingState<T> {
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  }, [fetcher]);

  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => setTick((value) => value + 1), []);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);

    async function run() {
      try {
        const result = await fetcherRef.current();
        if (cancelled) return;
        setData(result);
        setError(null);
        setLastUpdated(new Date());
      } catch (cause) {
        if (cancelled) return;
        setError(cause instanceof Error ? cause.message : "Request failed");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void run();
    const timer = window.setInterval(run, intervalMs);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [enabled, intervalMs, key, tick]);

  return { data, error, loading, lastUpdated, refresh };
}
