import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { texture } from './paint.ts';
import type { Reflections } from './reflections.ts';
import type { Light } from './tracks.ts';

// Paired vertices along the car's longitudinal sections keep the shoulder, sill
// and window edges continuous as the body flares over each wheel.
type Point = [number, number, number];

function skin(rows: Point[][]) {
  const vertices: number[] = [],
    indices: number[] = [];
  rows.forEach((row, j) => {
    row.forEach((point, i) => {
      const k = vertices.length / 3;
      const prev = k - row.length;
      if (i && j) indices.push(prev - 1, prev, k, prev - 1, k, k - 1);
      vertices.push(...point);
    });
  });
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function symmetric(half: Point[]) {
  return half.concat(
    half
      .slice(0, -1)
      .reverse()
      .map(([x, y, z]) => [-x, y, z]),
  );
}

function coachwork(compact = false) {
  // z, half width, shoulder height, deck height, corner setback
  const rings = [
    [-2.28, 0.74, 0.44, 0.45, -0.04],
    [-2.22, 0.92, 0.54, 0.51, -0.08],
    [-2.08, 0.989, 0.64, 0.58, -0.04],
    [-1.7, 1.025, 0.763, 0.65, 0],
    [-1.34, 1.032, 0.808, 0.69, 0],
    [-0.82, 0.992, 0.776, 0.73, 0],
    [-0.2, 0.978, 0.77, 0.76, 0],
    [0.4, 0.992, 0.794, 0.79, 0],
    [0.85, 1.035, 0.86, 0.837, 0],
    [1.29, 1.066, 0.928, 0.873, 0],
    [1.58, 1.067, 0.934, 0.89, 0.012],
    [1.88, 1.05, 0.925, 0.898, 0.028],
    [2.12, 1.03, 0.905, 0.903, 0.065],
    [2.23, 1.015, 0.87, 0.899, 0.102],
    [2.263, 1.005, 0.847, 0.878, 0.125],
    [2.272, 0.993, 0.82, 0.853, 0.13],
  ].map(([z, w, h, deck, bend]) => {
    const point = (x: number, y: number): Point => [w * x, y, z - bend * x ** 6];
    return symmetric([
      point(0.82, 0.157),
      point(0.923, 0.189),
      point(0.963, 0.246),
      point(0.985, 0.334),
      point(0.994, 0.399),
      point(0.995, 0.439),
      point(0.988, 0.456),
      point(0.985, 0.466),
      point(0.99, 0.477),
      point(0.999, h * 0.82),
      point(1, h - 0.095),
      point(0.995, h - 0.052),
      point(0.981, h - 0.021),
      point(0.957, h),
      point(0.914, h + 0.012),
      point(0.854, h + 0.014),
      point(0.79, deck + 0.009),
      point(0.727, deck - 0.002),
      point(0.62, deck),
      point(0.4, deck + 0.008),
      point(0, deck + 0.013),
    ]);
  });
  if (compact) {
    // Keep the wheel arches and both ends of the car, but skip the narrow trim strips.
    const sections = [0, 2, 4, 6, 9, 11, 13, 15].map((i) => rings[i].filter((_, j) => j % 4 === 0));
    rings.splice(0, rings.length, ...sections);
  }
  const cap = (ring: Point[], z: number) => ring.map(([x, y]): Point => [x * 0.002, 0.52 + y * 0.002, z]);
  // Duplicate the rim so normals on the rear panel don't interpolate across the corner.
  const rear = rings.at(-1)!.map(([x, y, z]): Point => [x, y, z]);
  return skin([cap(rings[0], -2.28), ...rings, rear, cap(rear, 2.273)]);
}

// A distant opponent is one opaque draw. Bake broad highlights into vertex
// colors and keep the lamps, spoiler and wheel silhouette readable at racing speed.
function distantCar(paint: number, wing: boolean, light: Light) {
  const pieces: T.BufferGeometry[] = [];
  const shade = light === 'Night' ? 0.54 : light === 'Sunset' ? 0.8 : 1;
  function add(shape: T.BufferGeometry, color: number, lit = false) {
    const geo = shape.toNonIndexed();
    geo.deleteAttribute('uv');
    const normals = geo.getAttribute('normal');
    const colors = new Float32Array(normals.count * 3);
    const tint = new T.Color(color);
    for (let i = 0; i < normals.count; i++) {
      const strength = lit ? 1 : shade * (0.52 + 0.44 * normals.getY(i) + 0.12 * normals.getX(i));
      colors[i * 3] = tint.r * strength;
      colors[i * 3 + 1] = tint.g * strength;
      colors[i * 3 + 2] = tint.b * strength;
    }
    geo.setAttribute('color', new T.BufferAttribute(colors, 3));
    geo.deleteAttribute('normal');
    pieces.push(geo);
    shape.dispose();
  }
  function box(color: number, w: number, h: number, d: number, x: number, y: number, z: number, lit = false) {
    add(new T.BoxGeometry(w, h, d).translate(x, y, z), color, lit);
  }
  add(coachwork(true), paint);
  const cabin = (z: number, width: number, height: number): Point[] =>
    symmetric([
      [0.86, 0.72, z],
      [width, height, z],
      [0, height + 0.038, z],
    ]);
  add(
    skin([cabin(-1.25, 0.85, 0.75), cabin(-0.6, 0.68, 1.28), cabin(0.65, 0.7, 1.3), cabin(1.7, 0.8, 0.91)]),
    0x516278,
  );
  box(paint, 1.4, 0.055, 1.25, 0, 1.32, 0.025);
  const trim = 0x10121b;
  box(paint, 1.88, 0.29, 0.15, 0, 0.36, 2.22);
  box(trim, 1.78, 0.26, 0.1, 0, 0.62, 2.27);
  box(trim, 1.82, 0.13, 0.16, 0, 0.2, 2.23);
  box(0xb4bac6, 0.44, 0.14, 0.04, 0, 0.63, 2.32);
  for (const side of [-1, 1]) {
    box(0xff1524, 0.56, 0.11, 0.055, side * 0.62, 0.64, 2.32, true);
    for (const z of [-1.41, 1.43]) {
      const wheel = new T.CylinderGeometry(0.37, 0.37, 0.3, 8);
      add(wheel.rotateZ(Math.PI / 2).translate(side * 0.94, 0.365, z), trim);
    }
    if (wing) box(trim, 0.045, 0.25, 0.09, side * 0.54, 1, 2.02);
  }
  if (wing) box(trim, 1.98, 0.06, 0.24, 0, 1.13, 2.035);
  const geometry = mergeGeometries(pieces);
  pieces.forEach((part) => part.dispose());
  return new T.Mesh(geometry, new T.MeshBasicMaterial({ vertexColors: true }));
}

function glazing(z: number, w: number, h: number, sag: number) {
  const row: Point[] = [];
  for (let i = 12; i >= -12; i--) {
    const t = i / 12;
    row.push([w * t, h - sag * t * t - 0.018 * t ** 8, z - 0.052 * t * t]);
  }
  return row;
}

function numberPlate() {
  return texture(384, 112, (c) => {
    c.fillStyle = '#111724';
    c.fillRect(0, 0, 384, 112);
    c.fillStyle = '#d0d6d9';
    c.fillRect(8, 7, 368, 98);
    c.fillStyle = '#233047';
    c.textAlign = 'center';
    c.font = 'bold 18px Arial';
    c.fillText('O V E R D R I V E', 192, 28);
    c.font = 'bold 72px monospace';
    c.fillText('OD·01', 192, 91, 290);
    for (const x of [25, 359]) {
      c.beginPath();
      c.arc(x, 57, 5, 0, Math.PI * 2);
      c.fill();
    }
  });
}

function exhaustPlume() {
  const map = texture(8, 128, (c) => {
    const heat = c.createLinearGradient(0, 128, 0, 0);
    heat.addColorStop(0, '#f4ffff');
    heat.addColorStop(0.16, '#8ceeffeb');
    heat.addColorStop(0.45, '#268cff9c');
    heat.addColorStop(1, '#3944fc00');
    c.fillStyle = heat;
    c.fillRect(0, 0, 8, 128);
  });
  return new T.MeshBasicMaterial({ map, transparent: true, blending: T.AdditiveBlending, depthWrite: false });
}

// A box with a single wide face cuts through the boot when its ends curve
// inwards. Subdivide across the width before rounding the trim and lamps.
function rearPanel(w: number, h: number, d: number, radius: number) {
  const steps = radius ? 4 : 1;
  const geometry = new T.BoxGeometry(w, h, d, Math.ceil(w * 12), steps, steps);
  if (!radius) return geometry;
  const { position, normal } = geometry.attributes;
  const point = new T.Vector3();
  const centre = new T.Vector3();
  const max = new T.Vector3(w, h, d).multiplyScalar(0.5).subScalar(radius);
  const min = max.clone().negate();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    centre.copy(point).clamp(min, max);
    point.sub(centre).normalize();
    normal.setXYZ(i, point.x, point.y, point.z);
    centre.addScaledVector(point, radius);
    position.setXYZ(i, centre.x, centre.y, centre.z);
  }
  return geometry;
}

// Carry the same shallow curve across the boot lid, bumper, trim and lamps.
// Transform their normals too, so reflections run continuously around the rear.
function roundTail(geometry: T.BufferGeometry) {
  const { position, normal } = geometry.attributes;
  const n = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    const z = position.getZ(i);
    if (z <= 1.8 || position.getY(i) > 1) continue;
    const x = position.getX(i);
    const bend = (z - 1.8) * 0.2;
    position.setZ(i, z - bend * x ** 4);
    n.fromBufferAttribute(normal, i);
    n.z /= 1 - 0.2 * x ** 4;
    n.x += 4 * bend * x ** 3 * n.z;
    n.normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
}

export function makeCar(
  color: number,
  reflections: Reflections,
  glow: T.Texture,
  index: number,
  light: Light,
  performanceMode: boolean,
  detailRange?: number,
) {
  const player = index === 0;
  const detailed = player && !performanceMode;
  const group = new T.Group();
  const phong = (color: number, specular = 0x33333b, shininess = 45) =>
    new T.MeshPhongMaterial({ color, specular, shininess });
  const paint = reflections.coat(phong(color, 0xfff1e9, 82), 'paint');
  paint.emissive.setHex(color).multiplyScalar(light === 'Night' ? 0.18 : 0.034);
  const glass = reflections.coat(phong(0x071122, 0x899da7, 110), 'glass');
  glass.side = T.DoubleSide;
  glass.transparent = detailed;
  glass.opacity = detailed ? 0.6 : 1;
  const carbon = phong(0x171924, 0x51525c, 65);
  const rubber = phong(0x08090c, 0x141414);
  const metal = reflections.coat(phong(0x92969d, 0xffffff, 100), 'metal');
  const lens = phong(0x560517, 0xa59397, 78);
  const led = new T.MeshBasicMaterial({ color: light === 'Day' ? 0xb5091e : 0xff2438 });
  const white = new T.MeshBasicMaterial({ color: 0xffeedc });
  const pieces = new Map<T.Material, T.BufferGeometry[]>();
  function add(mat: T.Material, geo: T.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    if (!pieces.has(mat)) pieces.set(mat, []);
    geo.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    geo.deleteAttribute('uv');
    pieces.get(mat)!.push(geo.index ? geo.toNonIndexed() : geo);
  }
  function box(
    mat: T.Material,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    r = 0,
  ) {
    const geo =
      z > 2 && y < 1 && w > 0.4
        ? rearPanel(w, h, d, detailed ? r : 0)
        : r && detailed
          ? new RoundedBoxGeometry(w, h, d, 2, r)
          : new T.BoxGeometry(w, h, d);
    add(mat, geo, x, y, z, rx, ry, rz);
  }
  function rod(mat: T.Material, radius: number, a: Point, b: Point) {
    const from = new T.Vector3(...a),
      to = new T.Vector3(...b);
    const delta = to.clone().sub(from);
    const mid = from.lerp(to, 0.5);
    const geo = new T.CylinderGeometry(radius, radius, delta.length(), 8);
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize()));
    add(mat, geo, mid.x, mid.y, mid.z);
  }

  add(paint, coachwork());
  add(
    paint,
    skin([
      glazing(-0.6, 0.677, 1.277, 0.045),
      glazing(-0.45, 0.695, 1.321, 0.046),
      glazing(-0.17, 0.711, 1.344, 0.048),
      glazing(0.27, 0.713, 1.347, 0.046),
      glazing(0.53, 0.711, 1.335, 0.046),
      glazing(0.65, 0.704, 1.315, 0.046),
    ]),
  );
  add(glass, skin([glazing(-1.24, 0.85, 0.724, 0.006), glazing(-0.6, 0.677, 1.277, 0.045)]));
  add(
    glass,
    skin([
      glazing(0.65, 0.704, 1.315, 0.046),
      glazing(0.83, 0.72, 1.255, 0.047),
      glazing(1.37, 0.778, 1.032, 0.049),
      glazing(1.69, 0.797, 0.906, 0.035),
    ]),
  );
  // Parcel shelf, headrests and crossed roll cage under the curved backlight.
  box(carbon, 1.58, 0.065, 1, 0, 0.879, 1.07);
  if (detailed) {
    for (let j = 1; j < 9; j++) {
      const z = 0.67 + j * 0.111;
      const y = 1.325 - j * 0.044;
      const w = 0.652 + j * 0.009;
      for (const side of [-1, 1]) rod(carbon, 0.002, [0, y, z], [side * w, y - 0.044, z - 0.047]);
    }
  }
  for (const side of [-1, 1]) {
    if (detailed) {
      box(rubber, 0.35, 0.36, 0.18, 0.385 * side, 1, 0.33, -0.15, 0, 0, 0.07);
      rod(metal, 0.022, [side * 0.566, 1.224, 0.714], [-side * 0.565, 0.905, 1.35]);
      rod(carbon, 0.032, [side * 0.61, 1.231, 0.683], [side * 0.692, 0.914, 1.54]);
      rod(rubber, 0.005, [side * 0.753, 0.908, 1.64], [side * 0.74, 0.902, 2.217]);
    }
    const pane = [
      [-1.25, 0.731, 0.857],
      [-0.58, 1.207, 0.673],
      [0.58, 1.226, 0.711],
      [1.49, 0.849, 0.812],
    ];
    add(
      glass,
      skin(
        pane.map(([z, y, x]) => [
          [side * x, y, z],
          [side * 0.904, 0.715, z],
        ]),
      ),
    );
    rod(paint, 0.039, [side * 0.675, 1.208, -0.605], [side * 0.88, 0.71, -1.26]);
    rod(carbon, 0.026, [side * 0.708, 1.247, 0.2], [side * 0.894, 0.748, 0.2]);
    rod(paint, 0.04, [side * 0.672, 1.219, -0.61], [side * 0.704, 1.245, 0.575]);
    rod(paint, 0.067, [side * 0.706, 1.214, 0.574], [side * 0.826, 0.844, 1.649]);
    rod(carbon, 0.014, [side * 0.67, 1.24, 0.639], [side * 0.75, 0.871, 1.65]);
    box(carbon, 0.179, 0.038, 0.067, side * 0.929, 0.899, -0.63, 0, 0, side * 0.34);
    box(paint, 0.208, 0.096, 0.142, side * 1.048, 0.952, -0.64, 0.18, -side * 0.23, 0, 0.041);
    box(rubber, 0.177, 0.077, 0.022, side * 1.062, 0.95, -0.574, 0, -side * 0.23, 0, 0.016);
    box(metal, 0.141, 0.057, 0.014, side * 1.063, 0.95, -0.562, 0, -side * 0.23, 0, 0.006);
    box(carbon, 0.11, 0.081, 2.17, side * 0.962, 0.147, 0, 0, 0, 0, 0.03);
    box(white, 0.55, 0.053, 0.12, side * 0.67, 0.532, -2.189, -0.24, -side * 0.31, side * 0.12);
    for (const z of [-1.41, 1.43]) {
      const disc = (mat: T.Material, radius: number, x: number, width: number) =>
        add(
          mat,
          new T.CylinderGeometry(radius, radius, width, detailed ? 32 : performanceMode ? 10 : 16),
          side * x,
          0.363,
          z,
          0,
          0,
          Math.PI / 2,
        );
      disc(rubber, 0.372, 0.935, 0.292);
      disc(metal, 0.285, 1.076, 0.018);
      disc(carbon, 0.267, 1.084, 0.01);
      if (detailed) {
        for (let j = 0; j < 6; j++)
          box(metal, 0.017, 0.505, 0.019, side * 1.094, 0.363, z, (j * Math.PI) / 6);
        disc(rubber, 0.07, 1.106, 0.016);
      }
    }
  }
  // Recessed rear fascia with wraparound lenses and a separate lower valance.
  box(rubber, 1.76, 0.275, 0.093, 0, 0.635, 2.253, 0, 0, 0, 0.041);
  box(paint, 1.853, 0.096, 0.118, 0, 0.799, 2.219, 0, 0, 0, 0.036);
  box(paint, 1.906, 0.168, 0.171, 0, 0.408, 2.215, 0, 0, 0, 0.072);
  box(paint, 1.828, 0.089, 0.126, 0, 0.324, 2.218, 0, 0, 0, 0.043);
  box(carbon, 1.716, 0.155, 0.147, 0, 0.219, 2.229, 0.08, 0, 0, 0.049);
  box(carbon, 1.889, 0.036, 0.224, 0, 0.141, 2.164, 0.075, 0, 0, 0.016);
  box(rubber, 1.845, 0.014, 0.118, 0, 0.492, 2.239, 0, 0, 0, 0.006);
  for (let i = -3; i <= 3; i++) box(carbon, 0.021, 0.134, 0.27, i * 0.15, 0.16, 2.18, -0.23);
  for (const side of [-1, 1]) {
    const yaw = side * 0.105;
    box(rubber, 0.633, 0.249, 0.129, side * 0.625, 0.636, 2.251, 0, yaw, side * 0.04, 0.047);
    box(lens, 0.591, 0.198, 0.087, side * 0.626, 0.636, 2.284, 0, yaw, side * 0.04, 0.039);
    for (const row of [-1, 1]) {
      const y = 0.633 + row * 0.043;
      box(led, 0.528, 0.019, 0.013, side * 0.636, y, 2.33, 0, yaw, side * 0.045, 0.006);
      if (detailed) {
        box(lens, 0.53, 0.026, 0.014, side * 0.636, y - 0.022, 2.327, 0, yaw, side * 0.045, 0.006);
        box(metal, 0.5, 0.006, 0.01, side * 0.635, y + 0.017, 2.329, 0, yaw, side * 0.045);
      }
    }
    box(led, 0.021, 0.093, 0.014, side * 0.89, 0.643, 2.304, 0, yaw, -side * 0.12);
    box(carbon, 0.016, 0.21, 0.018, side * 0.59, 0.63, 2.337, 0, yaw, -side * 0.2);
    box(lens, 0.21, 0.022, 0.045, side * 0.755, 0.379, 2.274, 0, side * 0.09, 0, 0.009);
    for (const offset of [0.624, 0.779]) {
      add(metal, new T.CylinderGeometry(0.059, 0.064, 0.126, 24), side * offset, 0.209, 2.27, Math.PI / 2);
      add(rubber, new T.CylinderGeometry(0.051, 0.051, 0.018, 24), side * offset, 0.209, 2.328, Math.PI / 2);
      if (detailed) add(metal, new T.TorusGeometry(0.056, 0.005, 6, 28), side * offset, 0.209, 2.338);
    }
    if (player || index % 2 === 0) {
      rod(carbon, 0.019, [side * 0.538, 0.891, 1.935], [side * 0.538, 1.124, 2.034]);
      box(carbon, 0.075, 0.016, 0.165, side * 0.539, 0.911, 1.978, 0, 0, 0, 0.006);
      box(carbon, 0.024, 0.146, 0.297, side * 0.983, 1.144, 2.032, 0.11, 0, 0, 0.011);
    }
  }
  if (player || index % 2 === 0) {
    box(carbon, 1.984, 0.035, 0.23, 0, 1.133, 2.035, -0.078, 0, 0, 0.016);
    box(carbon, 1.977, 0.02, 0.041, 0, 1.147, 2.146, -0.21, 0, 0, 0.009);
  } else box(paint, 1.72, 0.052, 0.128, 0, 0.916, 2.144, -0.13);
  if (player) {
    for (let i = -1; i <= 1; i++) box(metal, 0.022, 0.066, 0.016, i * 0.036, 0.801, 2.284, 0, 0, -0.46);
    const plate = new T.Mesh(
      new T.PlaneGeometry(0.489, 0.151),
      new T.MeshPhongMaterial({ map: numberPlate() }),
    );
    plate.position.set(0, 0.631, 2.307);
    group.add(plate);
  } else box(metal, 0.435, 0.136, 0.023, 0, 0.633, 2.301);
  for (const [material, parts] of pieces) {
    const geometry = mergeGeometries(parts);
    roundTail(geometry);
    const mesh = new T.Mesh(geometry, material);
    mesh.receiveShadow = true;
    group.add(mesh);
    parts.forEach((part) => part.dispose());
  }

  let updateDetail: ((gap: number) => void) | undefined;
  if (!player && detailRange !== undefined) {
    const near = new T.Group();
    near.add(...group.children.slice());
    const far = distantCar(color, index % 2 === 0, light);
    far.visible = false;
    group.add(near, far);
    // Leave a two-metre margin so a close battle doesn't flicker between meshes.
    updateDetail = (gap) => {
      far.visible = gap > detailRange - (far.visible ? 2 : 0);
      near.visible = !far.visible;
    };
  }

  // Project the bonnet, deck and roof along the sun vector in local road space.
  // A single transparent plane combines that silhouette with the contact patch.
  const shadowOffset = new T.Vector2();
  const shadow = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { shadowOffset: { value: shadowOffset } },
      vertexShader: `
      uniform vec2 shadowOffset;
      varying vec2 local;
      void main(){
        local = position.xy * vec2(1.,-1.) * (vec2(3.4,6.) + 1.4 * abs(shadowOffset)) + .7 * shadowOffset;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(local.x,.04,local.y,1.);
      }
    `,
      fragmentShader: `
      uniform vec2 shadowOffset;
      varying vec2 local;
      // Sweep a rounded rectangle along the light direction, so the shadow
      // stays connected even when sunlight comes across the car from the side.
      float silhouette(vec2 p,vec2 extent,vec2 sweep){
        vec2 axis = vec2(-sweep.y,sweep.x)/max(.001,length(sweep));
        vec2 q = abs(p - .5*sweep) - extent - .5*abs(sweep) + .2;
        float corner = length(max(q,0.))+min(max(q.x,q.y),0.)-.2;
        float side = abs(dot(p,axis))-dot(extent-.2,abs(axis))-.2;
        return max(corner,side);
      }
      void main(){
        float d = silhouette(local,vec2(1.04,2.32),vec2(0.));
        float contact = 1.-smoothstep(-.24,.66,d);
        float body = silhouette(local,vec2(1.,2.22),.79*shadowOffset);
        float roof = silhouette(local,vec2(.74,1.06),1.3*shadowOffset);
        float shade = 1.-smoothstep(-.12,.24,min(body,roof));
        gl_FragColor=vec4(.002,.003,.006,.93*contact+.48*shade*(1.-contact));
        #include <colorspace_fragment>
      }
    `,
    }),
  );
  shadow.frustumCulled = false;
  group.add(shadow);
  const tail = new T.SpriteMaterial({
    map: glow,
    color: 0xff1008,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  const flames = new T.Group();
  flames.position.z = 2.334;
  const plume = player ? exhaustPlume() : undefined;
  group.add(flames);
  const pool = performanceMode
    ? null
    : new T.MeshBasicMaterial({
        map: glow,
        color: 0xff1621,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      });
  for (const side of [-1, 1]) {
    const flare = new T.Sprite(tail);
    flare.position.set(side * 0.663, 0.635, 2.386);
    flare.scale.set(1.51, 0.61, 1);
    group.add(flare);
    if (pool) {
      const reflection = new T.Mesh(new T.PlaneGeometry(1.27, 3.3), pool);
      reflection.rotation.x = -Math.PI / 2;
      reflection.position.set(side * 0.683, 0.041, 2.94);
      group.add(reflection);
    }
    if (plume) {
      const ice = new T.Sprite(
        new T.SpriteMaterial({ map: glow, color: 0x34baff, blending: T.AdditiveBlending, depthWrite: false }),
      );
      ice.scale.set(1.28, 0.94, 1);
      ice.position.set(side * 0.704, 0.239, 0.27);
      flames.add(ice);
      for (const offset of [0.624, 0.779]) {
        const jet = new T.Mesh(new T.CylinderGeometry(0.028, 0.066, 0.96, 10, 1, true), plume);
        jet.position.set(side * offset, 0.209, 0.48 - 0.106 * offset ** 4);
        jet.rotation.x = Math.PI / 2;
        flames.add(jet);
      }
    }
  }
  group.traverse((object) => object.layers.set(1));
  return { group, tail, pool, flames, shadowOffset, shadow, updateDetail };
}
