import { readSaved, writeSaved } from '../../utils/storage.ts';

export const qualities = ['Performance', 'Balanced', 'High'] as const;
export type Quality = (typeof qualities)[number];
export interface Graphics {
  quality: Quality;
  showFps: boolean;
}

const key = 'vibe-overdrive-graphics-v1';
export function loadGraphics(): Graphics {
  try {
    const saved = JSON.parse(readSaved(key) || '{}');
    return {
      quality: qualities.find((q) => q === saved?.quality) ?? 'Performance',
      showFps: saved?.showFps === true,
    };
  } catch {
    return { quality: 'Performance', showFps: false };
  }
}

export const saveGraphics = (graphics: Graphics) => writeSaved(key, JSON.stringify(graphics));

export const presets = {
  Performance: { scale: 0.6, floor: 0.4, shadowSize: 0, buildingRows: 1, rivalRange: 175 },
  Balanced: { scale: 0.8, floor: 0.58, shadowSize: 1024, buildingRows: 2, rivalRange: 245 },
  High: { scale: 1, floor: 0.76, shadowSize: 2048, buildingRows: 3, rivalRange: 340 },
};

// Only use these on touch-first devices. A narrow desktop window keeps its usual renderer.
export const mobilePresets = {
  Performance: { scale: 0.88, floor: 0.66, facadeScale: 0.5, detailRange: 10, pixels: 1000000 },
  Balanced: { scale: 0.94, floor: 0.74, facadeScale: 0.75, detailRange: 20, pixels: 1450000 },
  High: { scale: 1, floor: 0.82, facadeScale: 1, detailRange: 36, pixels: 1900000 },
};

export function renderRatio(
  width: number,
  height: number,
  dpr: number,
  scale: number,
  mobilePixels?: number,
) {
  const base = Math.min(dpr, 1.65, Math.sqrt(1900000 / (width * height)));
  if (!mobilePixels) return scale * base;
  return Math.min(Math.sqrt(mobilePixels / (width * height)), Math.max(1, scale * base));
}

// Sample real frame intervals, independently of the capped physics timestep.
// Downshift quickly, but wait for sustained headroom before trying more pixels.
export function frameBudget(quality: Quality, mobile = false) {
  const { scale, floor } = mobile ? mobilePresets[quality] : presets[quality];
  let frames = 0,
    elapsed = 0,
    slow = 0,
    fast = 0;
  let resolution = scale;
  let fps = 0;
  return {
    get resolution() {
      return resolution;
    },
    get fps() {
      return fps;
    },
    sample(seconds: number) {
      if (seconds <= 0) return false;
      elapsed += seconds;
      frames++;
      if (elapsed < 0.75) return false;
      fps = Math.round(frames / elapsed);
      frames = elapsed = 0;
      slow = fps < 54 ? slow + 1 : 0;
      fast = fps >= 59 ? fast + 1 : 0;
      const before = resolution;
      if (slow >= 2 || fps < 35) {
        resolution = Math.max(floor, resolution - 0.1);
        slow = 0;
      } else if (fast >= 10) {
        resolution = Math.min(scale, resolution + 0.1);
        fast = 0;
      }
      return before !== resolution;
    },
  };
}
