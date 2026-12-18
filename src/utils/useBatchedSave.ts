import { useCallback, useLayoutEffect, useRef } from 'react';

const pending = new Set<() => void>();

// Restart mounts a fresh game before the old one's unmount cleanup runs.
export function flushPendingSaves() {
  pending.forEach(flush => flush());
}

// Checkpoint continuous gameplay without serializing on every frame or tap.
export function useBatchedSave(key: string, snapshot: () => unknown) {
  const latest = useRef(snapshot);
  const timer = useRef<number | undefined>(undefined);

  const flush = useCallback(function flush() {
    if (timer.current === undefined) return;
    pending.delete(flush);
    window.clearTimeout(timer.current);
    timer.current = undefined;
    try {
      localStorage.setItem(key, JSON.stringify(latest.current()));
    } catch (error) {
      console.error('Failed to save', key, error);
    }
  }, [key]);

  useLayoutEffect(() => {
    if (latest.current === snapshot) return;
    latest.current = snapshot;
    pending.add(flush);
    timer.current ??= window.setTimeout(flush, 500);
  }, [snapshot, flush]);

  useLayoutEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden) flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      flush();
    };
  }, [flush]);
}
