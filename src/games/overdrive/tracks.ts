import { CatmullRomCurve3, Vector3 } from 'three';

export const cities = ['Tokyo', 'Miami', 'Monaco'] as const;
export const lights = ['Night', 'Day', 'Sunset'] as const;
export type Light = (typeof lights)[number];
export type City = (typeof cities)[number];
export const laps = 2;
export const edge = 9;
export const limit = edge - 1.2;
export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
export const wrap = (v: number, length: number) => ((v % length) + length) % length;

interface Layout {
  city: City;
  name: string;
  rise: number;
  points: [number, number][];
}

// Centreline control points in metres. Keep the start straight clear on both sides of (0,0).
export const layouts: Layout[] = [
  {
    city: 'Tokyo',
    name: 'Bay Loop',
    rise: 6,
    points: [
      [0, 0],
      [0, -185],
      [95, -300],
      [290, -325],
      [430, -230],
      [405, -85],
      [290, 10],
      [260, 145],
      [125, 228],
      [10, 155],
    ],
  },
  {
    city: 'Tokyo',
    name: 'Skyline Run',
    rise: 18,
    points: [
      [0, 0],
      [10, -205],
      [120, -290],
      [240, -245],
      [380, -315],
      [530, -300],
      [600, -170],
      [535, -50],
      [385, -45],
      [275, 95],
      [120, 225],
      [10, 180],
    ],
  },
  {
    city: 'Tokyo',
    name: 'East Dock',
    rise: 4,
    points: [
      [0, 0],
      [0, -250],
      [-120, -360],
      [-285, -360],
      [-390, -225],
      [-310, -120],
      [-180, -60],
      [-245, 45],
      [-465, 65],
      [-510, 210],
      [-390, 305],
      [-120, 245],
      [-10, 145],
    ],
  },
  {
    city: 'Tokyo',
    name: 'Cross Town',
    rise: 13,
    points: [
      [0, 0],
      [0, -165],
      [120, -260],
      [210, -380],
      [310, -410],
      [425, -305],
      [330, -155],
      [370, -45],
      [515, 20],
      [565, 160],
      [465, 245],
      [245, 155],
      [95, 220],
      [0, 145],
    ],
  },
  {
    city: 'Miami',
    name: 'Ocean Drive',
    rise: 3,
    points: [
      [0, 0],
      [0, -260],
      [115, -390],
      [290, -350],
      [390, -150],
      [385, 90],
      [285, 255],
      [95, 250],
      [0, 160],
    ],
  },
  {
    city: 'Miami',
    name: 'Palm Key',
    rise: 8,
    points: [
      [0, 0],
      [-25, -185],
      [-165, -255],
      [-360, -175],
      [-550, -280],
      [-705, -180],
      [-690, -45],
      [-535, 75],
      [-340, 80],
      [-165, 205],
      [-15, 155],
    ],
  },
  {
    city: 'Miami',
    name: 'Causeway',
    rise: 14,
    points: [
      [0, 0],
      [25, -235],
      [140, -340],
      [245, -290],
      [310, -105],
      [480, -80],
      [655, -160],
      [735, -65],
      [665, 75],
      [375, 190],
      [160, 310],
      [15, 185],
    ],
  },
  {
    city: 'Monaco',
    name: 'Port Azure',
    rise: 14,
    points: [
      [0, 0],
      [0, -170],
      [90, -245],
      [255, -220],
      [370, -135],
      [360, -15],
      [270, 55],
      [295, 195],
      [200, 285],
      [70, 230],
      [10, 120],
    ],
  },
  {
    city: 'Monaco',
    name: 'High Corniche',
    rise: 31,
    points: [
      [0, 0],
      [15, -210],
      [180, -340],
      [300, -285],
      [265, -165],
      [155, -80],
      [210, 30],
      [365, 10],
      [455, 135],
      [355, 265],
      [140, 310],
      [15, 175],
    ],
  },
  {
    city: 'Monaco',
    name: 'Riviera GP',
    rise: 24,
    points: [
      [0, 0],
      [0, -150],
      [-90, -245],
      [-240, -210],
      [-340, -315],
      [-480, -285],
      [-555, -135],
      [-440, -35],
      [-290, -65],
      [-250, 45],
      [-375, 145],
      [-355, 260],
      [-190, 350],
      [-30, 230],
    ],
  },
];

export interface Frame {
  x: number;
  y: number;
  z: number;
  rx: number;
  rz: number;
  grade: number;
  turn: number;
}

export function makeTrack(layout: Layout) {
  const curve = new CatmullRomCurve3(
    layout.points.map(([x, z]) => new Vector3(x, 0, z)),
    true,
  );
  curve.arcLengthDivisions = 1800;
  const count = Math.round(curve.getLength() / 2);
  const length = count * 2;
  const points = curve.getSpacedPoints(count).slice(0, count);
  points.forEach((p, i) => {
    const t = (i / count) * Math.PI * 2;
    p.y = layout.rise * (0.55 - 0.55 * Math.cos(t * 2) + 0.18 * Math.sin(t * 3));
  });
  const frames = points.map(({ x, y, z }, i) => {
    const a = points[wrap(i - 1, count)],
      b = points[(i + 1) % count];
    const dx = (b.x - a.x) / 4,
      dz = (b.z - a.z) / 4;
    return { x, y, z, rx: -dz, rz: dx, grade: (b.y - a.y) / 4, turn: 0 };
  });
  // Average the change in heading over a car length to soften spline joints.
  frames.forEach((p, i) => {
    const a = frames[wrap(i - 3, count)],
      b = frames[(i + 3) % count];
    p.turn = (a.rx * b.rz - a.rz * b.rx) / 12;
  });
  function at(distance: number): Frame {
    const n = wrap(distance, length) / 2;
    const i = Math.floor(n),
      t = n - i;
    const a = frames[i],
      b = frames[(i + 1) % count];
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      z: a.z + (b.z - a.z) * t,
      rx: a.rx + (b.rx - a.rx) * t,
      rz: a.rz + (b.rz - a.rz) * t,
      grade: a.grade + (b.grade - a.grade) * t,
      turn: a.turn + (b.turn - a.turn) * t,
    };
  }
  const pads = [0.09, 0.32, 0.57, 0.82].map((f, i) => {
    const d = Math.round(length * f);
    return { d, lane: Math.sign(at(d + 12).turn || 1) * (i % 2 ? 4.5 : 2.5) };
  });
  const xs = points.map((p) => p.x),
    zs = points.map((p) => p.z);
  const minX = Math.min(...xs),
    minZ = Math.min(...zs);
  const w = Math.max(...xs) - minX,
    h = Math.max(...zs) - minZ;
  const scale = Math.min(136 / w, 84 / h);
  const project = (frame: Frame) => ({
    x: 74 + (frame.x - minX - w / 2) * scale,
    y: 48 + (frame.z - minZ - h / 2) * scale,
  });
  const line = frames
    .filter((_, i) => i % 4 === 0)
    .map((frame) => {
      const { x, y } = project(frame);
      return x.toFixed(1) + ',' + y.toFixed(1);
    })
    .join(' ');
  return { layout, frames, at, length, pads, project, line };
}

export type Track = ReturnType<typeof makeTrack>;
