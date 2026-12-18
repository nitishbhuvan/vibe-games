import { useLayoutEffect, type RefObject } from 'react';

// A menu may be taller than the playfield. Bring the controls into view once
// the round starts, without recentering the player on each score update.
export function usePlayViewport(canvas: RefObject<HTMLCanvasElement | null>, playing: boolean) {
  useLayoutEffect(() => {
    if (!playing) return;
    const stage = canvas.current?.closest('.game-stage');
    if (!stage) return;
    const fit = () => {
      if (document.activeElement?.matches('input, textarea, [contenteditable]')) return;
      const bounds = stage.getBoundingClientRect();
      if (bounds.top < 0 || bounds.bottom > window.innerHeight) {
        stage.scrollIntoView({ block: bounds.height > window.innerHeight ? 'start' : 'nearest' });
      }
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [canvas, playing]);
}
