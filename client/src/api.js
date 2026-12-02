import { useEffect, useState } from 'react';

export async function requestJson(path, { method = 'GET', body, signal, cache } = {}) {
  const response = await fetch(`/api${path}`, {
    method,
    signal,
    cache,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (response.status === 204) return undefined;

  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error?.issues?.[0]?.message ?? data.error?.message ?? 'Request failed.');
    error.status = response.status;
    throw error;
  }

  return data;
}

export function useApiResource(path) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({ status: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    requestJson(path, { signal: controller.signal }).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ status: 'ready', data });
      },
      (error) => {
        if (!controller.signal.aborted) setResult({ status: 'error', error });
      },
    );
    return () => controller.abort();
  }, [path, attempt]);

  return {
    ...result,
    retry() {
      setResult({ status: 'loading' });
      setAttempt((previous) => previous + 1);
    },
    updateData(update) {
      setResult((previous) => previous.status === 'ready'
        ? { status: 'ready', data: update(previous.data) }
        : previous);
    },
  };
}

export function strategyPath(id) {
  return `/strategies/${encodeURIComponent(id)}`;
}
