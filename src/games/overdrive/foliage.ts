import * as T from 'three';
import { randomSource, texture } from './paint.ts';
import type { Light } from './tracks.ts';

// Paint a branching canopy once. Intersecting cutouts give it depth in motion,
// including a broken silhouette in the sun map.
export function canopy(light: Light) {
  const random = randomSource(927);
  const map = texture(512, 512, (c) => {
    const clusters: number[][] = [];
    function branch(x: number, y: number, length: number, angle: number, depth: number) {
      const a = x + Math.sin(angle) * length;
      const b = y - Math.cos(angle) * length;
      c.strokeStyle = depth > 3 ? '#473e32' : '#383324';
      c.lineWidth = 1 + depth ** 2 * 0.45;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo((x + a) / 2 + random() * 9 - 4, (y + b) / 2, a, b);
      c.stroke();
      if (depth > 0) {
        for (let i = -1; i <= 1; i++) {
          branch(
            a,
            b,
            length * (0.61 + random() * 0.18),
            angle * 0.77 + i * (0.35 + random() * 0.62) + random() * 0.28 - 0.14,
            depth - 1,
          );
        }
      } else clusters.push([a, b]);
    }
    branch(256, 524, 130, 0.04, 5);
    const shades = ['#16281a', '#233721', '#354b28', '#4a5f2f', '#677e38', '#87994a', '#acb967'];
    for (const [x, y] of clusters) {
      const lightness = random() * 2.5 + (320 - y) * 0.005;
      for (let i = 0; i < 300; i++) {
        const t = random() * Math.PI * 2;
        const r = Math.sqrt(random());
        const dx = Math.cos(t) * r,
          dy = Math.sin(t) * r;
        const v = Math.floor(lightness + random() * 2.5 - dy * 2 - r);
        c.fillStyle = shades[Math.max(0, Math.min(v, 6))];
        c.fillRect(x + dx * 34, y + dy * 29, 1 + random() * 5, 1 + random() * 4);
      }
    }
  });
  return new T.MeshBasicMaterial({
    map,
    alphaTest: 0.38,
    side: T.DoubleSide,
    color: light === 'Day' ? 0xffffff : light === 'Sunset' ? 0xffb884 : 0x566e99,
  });
}

export function palmLeaves() {
  const rand = randomSource(183);
  const map = texture(512, 128, (c) => {
    c.strokeStyle = '#c6bd83';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(0, 64);
    c.lineTo(512, 64);
    c.stroke();
    for (let i = 0; i < 165; i++) {
      const x = i * 3;
      for (const sign of [-1, 1]) {
        const width = sign * (0.24 + 0.76 * Math.sin((i / 165) * Math.PI)) * (40 + rand() * 24);
        c.strokeStyle = rand() < 0.5 ? '#a4c288' : '#e3e7af';
        c.lineWidth = 1 + rand() * 3;
        c.beginPath();
        c.moveTo(x, 64);
        c.quadraticCurveTo(x + 14, 64 + width * 0.74, x + 20 + rand() * 19, 64 + width);
        c.stroke();
      }
    }
  });
  const material = new T.MeshLambertMaterial({ map, alphaTest: 0.32, side: T.DoubleSide });
  const frond = new T.PlaneGeometry(1, 1, 10, 2);
  const pos = frond.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getX(i) + 0.5;
    const w = pos.getY(i);
    pos.setXYZ(i, 4.6 * t, 4.6 * t - 5.4 * t * t - Math.abs(w) * 0.69, w * 1.46);
  }
  frond.computeVertexNormals();
  return { material, frond };
}

// Layer broad patches of exposed limestone with finer tree cover. Wrapping
// the samples horizontally avoids a visible seam around each headland.
export function hillside() {
  const random = randomSource(514);
  const width = 1024,
    height = 512;
  const map = texture(width, height, (c) => {
    const field = new Float32Array(width * height);
    for (let scale = 128; scale >= 1; scale /= 2) {
      const cols = width / scale;
      const samples = Float32Array.from({ length: cols * (height / scale + 1) }, () => random() - 0.5);
      const weight = Math.pow(scale, 0.23);
      for (let y = 0; y < height; y++) {
        const row = Math.floor(y / scale) * cols;
        const t = (y % scale) / scale;
        for (let x = 0; x < width; x++) {
          const f = (x % scale) / scale;
          const left = row + Math.floor(x / scale);
          const right = row + ((left + 1) % cols);
          const a = samples[left] * (1 - f) + samples[right] * f;
          const b = samples[left + cols] * (1 - f) + samples[right + cols] * f;
          field[y * width + x] += weight * (a * (1 - t) + b * t);
        }
      }
    }
    const pixels = c.createImageData(width, height);
    for (let i = 0; i < field.length; i++) {
      const stone = T.MathUtils.smoothstep(field[i], 0.42, 1.45);
      const slope = field[i] - field[Math.max(0, i - width)];
      const light = 0.96 + slope * 0.55 + random() * 0.22;
      pixels.data[i * 4] = (60 + stone * 112) * light;
      pixels.data[i * 4 + 1] = (83 + stone * 81) * light;
      pixels.data[i * 4 + 2] = (47 + stone * 96) * light;
      pixels.data[i * 4 + 3] = 255;
    }
    c.putImageData(pixels, 0, 0);
  });
  map.wrapS = T.RepeatWrapping;
  return new T.MeshLambertMaterial({ map });
}
