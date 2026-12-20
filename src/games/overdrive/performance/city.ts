import * as T from 'three';
import { asphalt, environment, facade } from './environment.ts';
import { randomSource, texture } from '../paint.ts';
import { edge, type Frame, type Light, type Track } from '../tracks.ts';

const up = new T.Vector3(0, 1, 0);
const white = 0xffffff;
const basic = (color: number) => new T.MeshBasicMaterial({ color });
const surface = (map: T.Texture) => new T.MeshBasicMaterial({ map, side: T.DoubleSide });
const angle = (p: Frame) => Math.atan2(-p.rz, p.rx);
export const position = (p: Frame, lane = 0, height = 0) =>
  new T.Vector3(p.x + p.rx * lane, p.y + height, p.z + p.rz * lane);

// Batch repeated street furniture by geometry and material, including per-instance paint.
class Streets {
  cube = new T.BoxGeometry();
  solid = new T.MeshLambertMaterial();
  lit = basic(white);
  dummy = new T.Object3D();
  batches = new Map<T.Material, { shape: T.BufferGeometry; matrices: T.Matrix4[]; colors: number[] }>();

  put(
    material: T.Material,
    point: T.Vector3,
    w: number,
    h: number,
    d: number,
    yaw = 0,
    color = white,
    shape: T.BufferGeometry = this.cube,
    q?: T.Quaternion,
  ) {
    if (!this.batches.has(material)) this.batches.set(material, { shape, matrices: [], colors: [] });
    const batch = this.batches.get(material)!;
    this.dummy.position.copy(point);
    this.dummy.scale.set(w, h, d);
    if (q) this.dummy.quaternion.copy(q);
    else this.dummy.rotation.set(0, yaw, 0);
    this.dummy.updateMatrix();
    batch.matrices.push(this.dummy.matrix.clone());
    batch.colors.push(color);
  }

  beam(material: T.Material, a: T.Vector3, b: T.Vector3, diameter: number, color: number) {
    const diff = b.clone().sub(a);
    const q = new T.Quaternion().setFromUnitVectors(up, diff.clone().normalize());
    this.put(material, a.clone().lerp(b, 0.5), diameter, diff.length(), diameter, 0, color, this.cube, q);
  }

  flush(scene: T.Scene) {
    this.batches.forEach(({ shape, matrices, colors }, mat) => {
      const instances = new T.InstancedMesh(shape, mat, matrices.length);
      const building = mat instanceof T.MeshBasicMaterial && mat.map?.image.height >= 1024;
      instances.castShadow = mat === this.solid || building || (shape !== this.cube && !mat.transparent);
      instances.receiveShadow = mat === this.solid;
      matrices.forEach((m, i) => {
        instances.setMatrixAt(i, m);
        instances.setColorAt(i, new T.Color(colors[i]));
      });
      scene.add(instances);
    });
  }
}

function ribbon(
  scene: T.Scene,
  track: Track,
  mat: T.Material,
  a: number,
  ay: number,
  b: number,
  by: number,
  repeat: number,
) {
  const pos: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const n = track.frames.length;
  const tiles = Math.round(track.length / repeat);
  for (let i = 0; i <= n; i++) {
    const p = track.frames[i % n];
    pos.push(...position(p, a, ay).toArray(), ...position(p, b, by).toArray());
    uv.push(0, (i / n) * tiles, 1, (i / n) * tiles);
    const j = i * 2;
    if (i) indices.push(j - 2, j - 1, j, j - 1, j + 1, j);
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  shape.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  const strip = new T.Mesh(shape, mat);
  strip.receiveShadow = true;
  scene.add(strip);
}

function road(scene: T.Scene, track: Track, light: Light, s: Streets) {
  const night = light === 'Night';
  const map = asphalt(light);
  const material = new T.MeshPhongMaterial({
    map,
    specular: night ? 0x7789ad : 0x373947,
    shininess: 21,
    emissiveMap: map,
    emissive: night ? 0x454f83 : 0x151515,
    bumpMap: map,
    bumpScale: 0.023,
  });
  ribbon(scene, track, material, -edge, 0, edge, 0, 20);
  const wallTex = texture(512, 64, (c) => {
    c.fillStyle = night ? '#566481' : '#aaacb5';
    c.fillRect(0, 0, 512, 64);
    c.fillStyle = '#1c2642';
    c.fillRect(0, 9, 512, 22);
    c.fillStyle = night ? '#b8f6ff' : '#fff4da';
    c.fillRect(0, 10, 380, 5);
    c.fillStyle = '#ff5524';
    c.fillRect(392, 9, 115, 21);
    c.fillStyle = '#12172b66';
    c.fillRect(0, 48, 512, 16);
    c.fillRect(0, 0, 3, 64);
    c.fillRect(251, 0, 3, 64);
  });
  wallTex.wrapS = T.RepeatWrapping;
  wallTex.matrixAutoUpdate = false;
  wallTex.matrix.set(0, 1, 0, 1, 0, 0, 0, 0, 1);
  const wall = surface(wallTex);
  const pad = surface(
    texture(128, 256, (c) => {
      c.fillStyle = '#08638c';
      c.fillRect(0, 0, 128, 256);
      for (let y = 0; y < 250; y += 64) {
        c.fillStyle = '#79faff';
        c.beginPath();
        c.moveTo(0, y + 40);
        c.lineTo(64, y + 4);
        c.lineTo(128, y + 40);
        c.lineTo(128, y + 61);
        c.lineTo(64, y + 25);
        c.lineTo(0, y + 61);
        c.fill();
      }
    }),
  );
  for (const item of track.pads) {
    const p = track.at(item.d);
    const q = new T.Quaternion().setFromEuler(new T.Euler(Math.atan(p.grade), angle(p), 0, 'YXZ'));
    s.put(pad, position(p, item.lane, 0.048), 3.6, 0.055, 6, angle(p), white, s.cube, q);
  }
  for (const side of [-1, 1]) {
    const sideX = side * edge;
    ribbon(scene, track, wall, sideX, -0.04, sideX, 0.92, 10);
    ribbon(
      scene,
      track,
      new T.MeshLambertMaterial({ color: 0x868990, side: T.DoubleSide }),
      sideX,
      0.92,
      sideX + side * 0.58,
      0.92,
      12,
    );
    ribbon(
      scene,
      track,
      new T.MeshLambertMaterial({ color: 0x495369, side: T.DoubleSide }),
      sideX + side * 0.58,
      -8,
      sideX + side * 0.58,
      0.92,
      12,
    );
  }
  const line = surface(
    texture(512, 64, (c) => {
      for (let x = 0; x < 32; x++)
        for (let y = 0; y < 4; y++) {
          c.fillStyle = (x + y) % 2 ? '#191924' : 'white';
          c.fillRect(x * 16, y * 16, 16, 16);
        }
    }),
  );
  const banner = surface(
    texture(1024, 128, (c) => {
      c.fillStyle = '#0c1322';
      c.fillRect(0, 0, 1024, 128);
      c.fillStyle = 'white';
      c.font = 'italic 900 94px Arial';
      c.textAlign = 'center';
      c.fillText('OVERDRIVE', 512, 96);
      c.fillStyle = '#ff5721';
      for (const x of [40, 92, 144, 829, 881, 933]) {
        c.beginPath();
        c.moveTo(x, 112);
        c.lineTo(x + 40, 16);
        c.lineTo(x + 78, 16);
        c.lineTo(x + 38, 112);
        c.fill();
      }
    }),
  );
  const p = track.at(0);
  s.put(line, position(p, 0, 0.019), 18, 0.03, 2, angle(p));
  for (const side of [-1, 1]) {
    s.put(s.solid, position(p, side * 9.6, 3.7), 0.85, 8, 1.2, angle(p), 0x1b1d2a);
    s.put(s.lit, position(p, side * 9.2, 3.7), 0.12, 8, 1.24, angle(p), 0xff5c22);
  }
  s.put(banner, position(p, 0, 7.55), 21, 2.6, 1, angle(p));
  s.put(s.lit, position(p, 0, 6.19), 20.6, 0.12, 1, angle(p), 0xffe9cb);
  for (let i = 0; i < 6; i++) {
    const grid = track.at(-28.5 + i * 5);
    const x = i % 2 ? 2.4 : -2.4;
    s.put(s.lit, position(grid, x, 0.02), 3, 0.028, 0.09, angle(grid), 0xb6bfcc);
    for (const sign of [-1, 1])
      s.put(
        s.lit,
        position(track.at(-28 + i * 5), x + 1.46 * sign, 0.02),
        0.08,
        0.03,
        1,
        angle(grid),
        0xb6bfcc,
      );
  }
}

function billboard(word: string, color: string) {
  return surface(
    texture(512, 128, (c) => {
      c.fillStyle = '#09111d';
      c.fillRect(0, 0, 512, 128);
      c.strokeStyle = color;
      c.lineWidth = 8;
      c.strokeRect(2, 2, 508, 124);
      c.fillStyle = color;
      c.shadowBlur = 12;
      c.shadowColor = color;
      c.textAlign = 'center';
      c.font = 'italic 900 79px Arial';
      c.fillText(word, 256, 93, 455);
    }),
  );
}

function tower(s: Streets, base: T.Vector3) {
  const corners = (y: number, r: number) =>
    [-1, 1].flatMap((a) => [-1, 1].map((b) => base.clone().add(new T.Vector3(a * r, y, b * r))));
  let from = corners(-7, 23);
  for (const [height, r] of [
    [40, 12],
    [69, 7],
    [85, 5],
    [112, 3],
    [136, 2],
    [161, 1],
  ]) {
    const to = corners(height, r);
    for (let i = 0; i < 4; i++) {
      const color = height === 85 || height === 136 ? 0xffead0 : 0xff5a26;
      s.beam(s.lit, from[i], to[i], 1.5, color);
      for (const j of [1, 2]) {
        s.beam(s.lit, from[i], to[i ^ j], 0.58, color);
        s.beam(s.lit, to[i], to[i ^ j], 0.62, color);
      }
    }
    if (height === 69 || height === 112) {
      s.put(s.solid, base.clone().addScaledVector(up, height), r * 3, 6, r * 3, 0, 0x373340);
      s.put(s.lit, base.clone().addScaledVector(up, height + 2), r * 3.1, 1.6, r * 3.1, 0, 0xffd58d);
    }
    from = to;
  }
}

function suspension(s: Streets, track: Track, d: number) {
  const p = track.at(d);
  for (const side of [-1, 1]) {
    const x = side * 10.8;
    s.put(s.solid, position(p, x, 13), 1.65, 48, 2.2, angle(p), 0xc6c8da);
    s.put(s.lit, position(p, x - side * 0.84, 19), 0.1, 36, 2.2, angle(p), 0x7deaff);
    s.put(s.lit, position(p, x, 37), 1.4, 0.4, 2.2, angle(p), 0xff3244);
    for (let j = -70; j <= 70; j += 10) {
      if (j)
        s.beam(
          s.solid,
          position(p, x, 36 - Math.abs(j) * 0.14),
          position(track.at(d + j), x, 0),
          0.18,
          0xe0e4eb,
        );
    }
  }
  for (const y of [14, 32]) s.put(s.solid, position(p, 0, y), 21.6, 2, 2.1, angle(p), 0xd2d7e5);
}

export function makeCity(scene: T.Scene, track: Track, light: Light, glow: T.Texture) {
  const { city } = track.layout;
  const tokyo = city === 'Tokyo',
    miami = city === 'Miami',
    night = light === 'Night';
  const centre = new T.Box3()
    .setFromPoints(track.frames.map((p) => position(p)))
    .getCenter(new T.Vector3());
  const sky = environment(scene, light, miami ? -0.36 : 0.29, centre);
  const rand = randomSource(track.length);
  const s = new Streets();
  road(scene, track, light, s);
  const facades = [0, 1, 2].map((i) => surface(facade(light, i, !tokyo)));
  const leaves = new T.MeshLambertMaterial({ side: T.DoubleSide });
  const frond = new T.BufferGeometry();
  frond.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [
        0, 0, 0, 1.6, 0.9, -0.6, 1.6, 1.2, 0, 1.6, 0.9, 0.6, 3.1, 0.62, -0.39, 3.1, 0.78, 0, 3.1, 0.62,
        0.39, 4.1, -0.62, 0,
      ],
      3,
    ),
  );
  frond.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 5, 1, 5, 2, 2, 5, 6, 2, 6, 3, 4, 7, 5, 5, 7, 6]);
  frond.computeVertexNormals();
  function palm(base: T.Vector3) {
    const crown = base.clone().add(new T.Vector3(rand() * 1.5, 7 + rand() * 5, 0));
    s.beam(s.solid, base, crown, 0.34, 0x80644b);
    for (let j = 0; j < 10; j++)
      s.put(
        leaves,
        crown,
        0.85 + rand() * 0.45,
        0.4 + rand() * 1.6,
        1,
        0.63 * j + rand() * 0.3,
        j % 2 ? 0x377040 : 0x599040,
        frond,
      );
  }

  const signs = tokyo
    ? [billboard('TOKYO', '#ff5296'), billboard('高速', '#72f5ff'), billboard('APEX', '#fff9dc')]
    : [billboard(city.toUpperCase(), '#ff9086'), billboard('RACING', '#5efff1')];
  const arrows = [-1, 1].map((sign) =>
    surface(
      texture(256, 128, (c) => {
        c.fillStyle = '#151724';
        c.fillRect(0, 0, 256, 128);
        if (sign < 0) {
          c.translate(256, 0);
          c.scale(-1, 1);
        }
        c.strokeStyle = '#ffbc32';
        c.lineWidth = 23;
        for (let x = 0; x < 240; x += 82) {
          c.beginPath();
          c.moveTo(x + 17, 0);
          c.lineTo(x + 68, 64);
          c.lineTo(x + 17, 128);
          c.stroke();
        }
      }),
    ),
  );
  const lampGlow = new T.MeshBasicMaterial({
    map: glow,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const plane = new T.PlaneGeometry();
  const stone = new T.MeshLambertMaterial();
  const rock = new T.DodecahedronGeometry(1, 0);
  const shore = track.layout.points[2][0] > 0 ? -1 : 1;
  const seaSide = (d: number, side: number) =>
    side === shore &&
    (d < track.length * (tokyo ? 0.19 : 0.33) ||
      d > track.length * 0.84 ||
      (!tokyo && d > track.length * 0.55 && d < track.length * 0.68));
  const nearRoad = (p: T.Vector3, r: number) =>
    track.frames.some((f, i) => i % 5 === 0 && (f.x - p.x) ** 2 + (f.z - p.z) ** 2 < r * r);
  function building(base: T.Vector3, w: number, h: number, yaw: number) {
    const style = Math.floor(rand() * 3);
    const accent = tokyo ? [0x56ddff, 0xff4064, 0xffd793][style] : 0xffcb86;
    const roof = base.clone().addScaledVector(up, h);
    s.put(
      facades[style],
      base.clone().addScaledVector(up, h / 2),
      w,
      h,
      w,
      yaw,
      style === 0 ? 0xf1f4ff : white,
    );
    s.put(s.solid, base.clone().addScaledVector(up, 1), w + 0.2, 4, w + 0.2, yaw, 0x393947);
    s.put(s.solid, roof, w + 0.5, 0.9, w + 0.5, yaw, miami ? 0xe2b9ad : tokyo ? 0x34425b : 0xa3614e);
    if (!tokyo) {
      const balcony = miami ? [0xefe6e2, 0xedaf97, 0x97dbd9][style] : 0xe5d8c6;
      for (let y = 4; y < h; y += 4)
        s.put(s.solid, base.clone().addScaledVector(up, y), w + 1, 0.42, w + 1, yaw, balcony);
      if (!miami)
        s.put(s.solid, roof.clone().addScaledVector(up, 1.1), w * 0.8, 1.6, w * 0.84, yaw, 0xb17150);
    }
    if (tokyo || miami) {
      s.put(s.solid, roof.clone().addScaledVector(up, 1.7), w * 0.6, 3.2, w * 0.54, yaw, 0x535a67);
      if (rand() > 0.47) {
        s.put(s.lit, roof.clone().addScaledVector(up, -1), w + 0.45, 0.48, w + 0.45, yaw, accent);
        s.put(s.lit, roof.clone().addScaledVector(up, 4), 0.72, 1, 0.72, 0, 0xff2728);
      }
    }
  }
  // Blocks are checked against the whole circuit, including the other side of a hairpin.
  for (let d = 0; d < track.length; d += 32) {
    const p = track.at(d);
    for (const side of [-1, 1]) {
      if (seaSide(d, side)) {
        if (!tokyo && rand() < 0.62) {
          const boat = position(p, side * (38 + rand() * 60));
          boat.y = -4.75;
          if (!nearRoad(boat, 32)) {
            s.put(s.solid, boat, 5, 2.2, 14, angle(p), 0xe3e4ed);
            s.put(s.solid, boat.clone().addScaledVector(up, 1.5), 4, 1.5, 8, angle(p), 0xd7eaff);
            s.put(s.solid, boat.clone().addScaledVector(up, 8), 0.16, 16, 0.16, 0, 0xc4c6d2);
          }
        }
        continue;
      }
      const yaw = angle(p);
      for (let row = 0; row < 3; row++) {
        const w = 18 + rand() * 11;
        const lane = side * (34 + row * 39 + rand() * 4);
        const foot = position(p, lane);
        if (nearRoad(foot, w * 0.74 + 11)) continue;
        const hill = tokyo || miami ? 0 : row * 19;
        foot.y += hill - 2;
        const h = tokyo
          ? 23 + rand() * (row ? 110 : 62)
          : miami
            ? 12 + rand() * (row ? 54 : 27)
            : 10 + rand() * 19;
        s.put(
          s.solid,
          foot.clone().addScaledVector(up, -(foot.y + 7) / 2),
          w + 2,
          foot.y + 7,
          w + 2,
          yaw,
          0x555664,
        );
        building(foot, w, h, yaw);
        if (row === 0 && rand() > 0.34) {
          s.put(
            signs[Math.floor(rand() * signs.length)],
            position(p, lane - side * (w / 2 + 0.3), 7),
            0.9,
            4,
            16,
            yaw,
          );
        }
      }
      if (!tokyo && !miami) {
        const rockBase = position(p, side * (130 + rand() * 105));
        if (!nearRoad(rockBase, 99))
          s.put(stone, rockBase, 84, 60 + rand() * 125, 84, yaw, rand() > 0.5 ? 0x657455 : 0x777967, rock);
      }
    }
  }
  if (tokyo) {
    const base = position(track.at(232), shore * 103);
    base.y = -1;
    s.put(s.solid, base, 67, 10, 58, 0, 0x373746);
    s.put(s.lit, base.clone().addScaledVector(up, 3), 68, 0.7, 59, 0, 0xffbc68);
    tower(s, base);
    // An opposite bank across the bay with staggered towers and a lit seawall.
    for (let i = -12; i <= 15; i++) {
      const x = shore * (148 + rand() * 70);
      const z = i * 26;
      const height = 27 + rand() * 106;
      const p = new T.Vector3(x, -5, z);
      if (nearRoad(p, 36)) continue;
      s.put(s.solid, p, 64, 8, 36, 0, 0x253352);
      s.put(s.lit, p.clone().addScaledVector(up, 4), 64, 0.88, 36, 0, 0xffd18c);
      building(p, 20 + rand() * 12, height, 0);
    }
  } else if (!miami) {
    for (let i = 0; i < 29; i++) {
      const p = new T.Vector3(shore * (160 + rand() * 100), -4, -520 + i * 19);
      if (nearRoad(p, 120)) continue;
      s.put(stone, p, 90, rand() * 95 + 44, 97, rand(), i % 3 ? 0x657656 : 0x908885, rock);
      building(p.clone().add(new T.Vector3(-shore * 90, 0, 0)), 21, 22 + rand() * 24, 0);
    }
  }
  if (miami || tokyo) suspension(s, track, 106);
  for (let d = 0; d < track.length; d += 12) {
    const p = track.at(d),
      yaw = angle(p);
    for (const side of [-1, 1]) {
      if (!seaSide(d, side)) {
        s.put(s.solid, position(p, side * 16, -4.2), 13, 8.3, 17, yaw, 0x60616a);
        if (!tokyo && d % 24 === 0) palm(position(p, side * 14, -0.7));
        else if (!tokyo) s.put(stone, position(p, side * 15, 1), 3, 2.1, 5, yaw, 0x436444, rock);
      } else if (miami) {
        s.put(s.solid, position(p, side * 14, -3), 9, 5.9, 16, yaw, 0xcbbda1);
        palm(position(p, side * 14, -0.7));
      }
      if (side * p.turn < -0.007) {
        s.put(arrows[side < 0 ? 1 : 0], position(p, side * 9.6, 1.91), 4.4, 2.05, 0.22, yaw - side * 0.78);
      }
      if (d % 36 !== 0 || d === 0) continue;
      s.put(s.solid, position(p, side * 9.61, 4.5), 0.14, 9, 0.14, yaw, 0x53627a);
      s.put(s.solid, position(p, side * 8.35, 9), 2.62, 0.15, 0.28, yaw, 0x414557);
      s.put(s.lit, position(p, side * 7.32, 8.86), 1.53, 0.15, 0.37, yaw, 0xfffcdd);
      if (light !== 'Day') {
        s.put(lampGlow, position(p, side * 7.32, 8.79), 5, 3, 1, yaw, 0xffcb97, plane);
        const q = new T.Quaternion().setFromEuler(
          new T.Euler(Math.atan(p.grade) - Math.PI / 2, yaw, 0, 'YXZ'),
        );
        s.put(lampGlow, position(p, side * 7, 0.081), 4.2, 14, 1, yaw, 0x794a2b, plane, q);
      }
    }
  }
  // Covered section, open along one side to keep the waterfront visible.
  const tunnel = track.length * (tokyo ? 0.51 : 0.72);
  if (!miami)
    for (let i = 0; i < 18; i++) {
      const p = track.at(tunnel + i * 5),
        yaw = angle(p);
      s.put(s.solid, position(p, 0, 8.15), 24, 1.2, 7.5, yaw, 0x4a5161);
      s.put(s.solid, position(p, -shore * 10.8, 3.7), 1.5, 8, 7.5, yaw, 0x545b66);
      if (i % 2 === 0) s.put(s.solid, position(p, shore * 10.7, 3.8), 1.5, 8, 1.5, yaw, 0x596174);
      for (const sign of [-1, 1])
        s.put(s.lit, position(p, sign * 6.2, 7.39), 0.3, 0.2, 4.87, yaw, night ? 0x82f9ff : 0xffe4ba);
    }
  s.flush(scene);
  return sky;
}
