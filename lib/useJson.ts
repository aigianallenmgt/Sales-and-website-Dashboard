"use client";

import { useEffect, useState } from "react";

/**
 * Fetch JSON for a URL (null = don't fetch). Keeps the previous data while reloading,
 * except when `resetKey` (the company) changes: then data is cleared so two companies'
 * numbers are never shown together.
 */
export function useJson<T>(url: string | null, resetKey: string): { data: T | null; loading: boolean; error: string | null } {
  const [state, setState] = useState<{ data: T | null; loading: boolean; error: string | null }>({
    data: null,
    loading: false,
    error: null,
  });
  useEffect(() => {
    setState({ data: null, loading: false, error: null });
  }, [resetKey]);
  useEffect(() => {
    if (!url) return;
    const ctrl = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    fetch(url, { signal: ctrl.signal })
      .then(async (res) => {
        if (res.status === 401) {
          window.location.href = "/login";
          return;
        }
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
        setState({ data: body as T, loading: false, error: null });
      })
      .catch((e: Error) => {
        if (e.name !== "AbortError") setState((s) => ({ ...s, loading: false, error: e.message }));
      });
    return () => ctrl.abort();
  }, [url]);
  return state;
}
