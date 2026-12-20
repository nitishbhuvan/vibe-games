import * as T from 'three';
import type { Light } from './tracks.ts';

export function texture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function bloom() {
  return texture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 1, 64, 64, 64);
    for (const [i, a] of [1, 0.45, 0.16, 0.065, 0.025, 0].entries())
      g.addColorStop(i / 5, 'rgba(255,255,255,' + a + ')');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
}

export function reflections(light: Light) {
  const rand = randomSource(85);
  const tex = texture(1024, 512, (c) => {
    const middle = light === 'Night' ? '#6195da' : light === 'Sunset' ? '#ffaf75' : '#c6e8ff';
    const g = c.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, light === 'Night' ? '#172550' : '#559af1');
    g.addColorStop(0.44, middle);
    g.addColorStop(0.53, '#ffffff');
    g.addColorStop(0.54, '#0b121c');
    g.addColorStop(1, '#546275');
    c.fillStyle = g;
    c.fillRect(0, 0, 1024, 512);
    for (let x = 0; x < 1024; x += 28) {
      const h = rand() * 120 + 18;
      c.fillStyle = rand() > 0.5 ? '#121528' : '#24314a';
      c.fillRect(x, 260 - h, 27, h + 15);
      c.fillStyle = rand() > 0.7 ? '#ff7830' : '#ffffff';
      c.fillRect(x, 260 - h, 28, 3);
      for (let y = 260 - h; y < 260; y += 8) if (rand() > 0.5) c.fillRect(x + 2, y, 22, 3);
      if (rand() > 0.7) c.fillRect(x, 260 - h, 4, h + 75);
    }
  });
  tex.mapping = T.EquirectangularReflectionMapping;
  return tex;
}
