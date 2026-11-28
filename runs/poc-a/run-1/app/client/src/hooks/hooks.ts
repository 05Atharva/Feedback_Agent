import { useCallback, useEffect, useState } from 'react';

interface QueryState<T> {
  source: unknown;
  data?: T;
  error?: unknown;
}

export interface QueryResult<T> {
  data: T | undefined;
  error: unknown;
  loading: boolean;
  reload: () => void;
}

/**
 * Runs `fetcher` whenever its identity changes (wrap it in useCallback with the
 * values it depends on). Results for a previous fetcher are never shown, and a
 * `reload()` refetches in the background without flashing a loading state.
 */
export function useQuery<T>(fetcher: () => Promise<T>): QueryResult<T> {
  const [state, setState] = useState<QueryState<T>>({ source: null });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetcher().then(
      (data) => {
        if (!cancelled) setState({ source: fetcher, data });
      },
      (error: unknown) => {
        if (!cancelled) setState({ source: fetcher, error });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [fetcher, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const current = state.source === fetcher;
  return {
    data: current ? state.data : undefined,
    error: current ? state.error : undefined,
    loading: !current,
    reload,
  };
}

export function useDebounce<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(t);
  }, [value, delayMs]);
  return debounced;
}

export function useDocumentTitle(title: string): void {
  useEffect(() => {
    document.title = `${title} · Ledgerly`;
  }, [title]);
}
