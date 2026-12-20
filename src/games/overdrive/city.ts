import * as T from 'three';
import type { Reflections } from './reflections.ts';
import { mobilePresets, presets, type Quality } from './graphics.ts';
import { canopy, hillside, palmLeaves } from './foliage.ts';
import { asphalt, environment, facade } from './environment.ts';
import { randomSource, texture } from './paint.ts';
import { edge, type Frame, type Light, type Track } from './tracks.ts';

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

  flush(scene: T.Scene, mobile: boolean) {
    const filters: ((frustum: T.Frustum | null) => void)[] = [];
    this.batches.forEach(({ shape, matrices, colors }, mat) => {
      const instances = new T.InstancedMesh(shape, mat, matrices.length);
      instances.castShadow =
        mat === this.solid || mat instanceof T.MeshPhongMaterial || (shape !== this.cube && !mat.transparent);
      instances.receiveShadow = mat === this.solid;
      matrices.forEach((m, i) => {
        instances.setMatrixAt(i, m);
        instances.setColorAt(i, new T.Color(colors[i]));
      });
      scene.add(instances);
      if (mobile && matrices.length > 10) filters.push(filterInstances(instances, matrices));
    });
    if (filters.length) {
      const frustum = new T.Frustum();
      const clip = new T.Matrix4();
      // Three calls this before collecting objects, separately for the mirror and main camera.
      // The static shadow pass needs every caster, including those behind the camera.
      scene.onBeforeRender = (renderer, _scene, camera) => {
        const all = renderer.shadowMap.enabled && renderer.shadowMap.needsUpdate;
        frustum.setFromProjectionMatrix(
          clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
        );
        for (const filter of filters) filter(all ? null : frustum);
      };
    }
  }
}

// City meshes are static and sit at the scene root. Keep one draw per material
// and pack visible instances into its buffer, reusing unchanged slots across frames.
function filterInstances(mesh: T.InstancedMesh, matrices: T.Matrix4[]) {
  const colors = mesh.instanceColor!;
  const paint = matrices.map((_, i) => new T.Color().fromBufferAttribute(colors, i));
  mesh.geometry.computeBoundingSphere();
  const bounds = matrices.map((matrix) => mesh.geometry.boundingSphere!.clone().applyMatrix4(matrix));
  const slots = matrices.map((_, i) => i);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  colors.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled = false;
  return (frustum: T.Frustum | null) => {
    let count = 0;
    let first = bounds.length;
    for (let i = 0; i < bounds.length; i++) {
      if (frustum && !frustum.intersectsSphere(bounds[i])) continue;
      if (slots[count] !== i) {
        first = Math.min(first, count);
        slots[count] = i;
        mesh.setMatrixAt(count, matrices[i]);
        mesh.setColorAt(count, paint[i]);
      }
      count++;
    }
    mesh.count = count;
    mesh.visible = count > 0;
    if (first < count) {
      mesh.instanceMatrix.addUpdateRange(first * 16, (count - first) * 16);
      colors.addUpdateRange(first * 3, (count - first) * 3);
      mesh.instanceMatrix.needsUpdate = colors.needsUpdate = true;
    }
  };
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
  visible?: (distance: number) => boolean,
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
    if (i && (!visible || visible(((i - 0.5) / n) * track.length)))
      indices.push(j - 2, j - 1, j, j - 1, j + 1, j);
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  shape.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  const strip = new T.Mesh(shape, mat);
  strip.receiveShadow = true;
  strip.layers.set(1);
  scene.add(strip);
}

function road(
  scene: T.Scene,
  track: Track,
  light: Light,
  s: Streets,
  reflections: Reflections,
  quality: Quality,
) {
  const night = light === 'Night';
  const map = asphalt(light);
  if (quality !== 'High') map.anisotropy = quality === 'Performance' ? 2 : 4;
  const material = new T.MeshPhongMaterial({
    map,
    specular: night ? 0x363648 : 0x5c5450,
    shininess: night ? 46 : 32,
    emissiveMap: map,
    emissive: night ? 0x454f83 : 0x151515,
    bumpMap: quality === 'Performance' ? null : map,
    bumpScale: 0.007,
  });
  reflections.coat(material, 'road');
  ribbon(scene, track, material, -edge, 0, edge, 0, 20);
  const rand = randomSource(208);
  const wallTex = texture(1536, 96, (c) => {
    c.fillStyle = '#b5b3ad';
    c.fillRect(0, 0, 1536, 96);
    for (let i = 0; i < 11500; i++) {
      c.fillStyle = i % 2 ? '#ffffff1c' : '#110f1820';
      c.fillRect(rand() * 1536, rand() * 96, 1 + rand() * 2, 1 + rand() * 2);
    }
    for (let x = 0; x < 1536; x += 256) {
      c.fillStyle = '#312e30';
      c.fillRect(x, 0, 3, 96);
      c.fillStyle = '#e1ddd6';
      c.fillRect(x + 4, 0, 2, 96);
      c.fillStyle = '#5f5c5a';
      for (const y of [16, 66]) for (const dx of [21, 231]) c.fillRect(x + dx, y, 4, 4);
      c.fillStyle = '#d99543';
      c.fillRect(x + 12, 3, 36, 6);
    }
    c.fillStyle = '#143047';
    c.fillRect(512, 0, 512, 96);
    c.fillStyle = '#fa4c20';
    c.fillRect(512, 0, 14, 96);
    c.fillRect(1010, 0, 14, 96);
    c.textAlign = 'center';
    c.font = 'italic 900 54px Arial';
    c.fillStyle = '#f0f1f6';
    c.fillText('OVERDRIVE', 768, 69);
    const grime = c.createLinearGradient(0, 0, 0, 96);
    grime.addColorStop(0, '#ffffff39');
    grime.addColorStop(0.25, '#15121604');
    grime.addColorStop(0.8, '#14111945');
    grime.addColorStop(1, '#0b0a10ad');
    c.fillStyle = grime;
    c.fillRect(0, 0, 1536, 96);
  });
  wallTex.wrapS = T.RepeatWrapping;
  wallTex.matrixAutoUpdate = false;
  const wall = (side: number) => {
    const map = wallTex.clone();
    map.matrix.set(0, -side, 0, 1, 0, 0, 0, 0, 1);
    return new T.MeshLambertMaterial({ map, side: T.DoubleSide });
  };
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
    ribbon(scene, track, wall(side), sideX, -0.04, sideX, 0.92, 24);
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
    for (const y of [4, 14, 32, 36.75]) {
      s.put(s.solid, position(p, x, y), 2, 0.49, 2.5, angle(p), 0x4e5869);
    }
    s.put(s.lit, position(p, x - side * 0.84, 19), 0.1, 36, 2.2, angle(p), 0xbceaff);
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
  for (const y of [14, 32]) {
    s.put(s.solid, position(p, 0, y), 21.6, 1.85, 1.85, angle(p), 0x8e949e);
    for (const dy of [-0.91, 0.91])
      s.put(s.solid, position(p, 0, y + dy), 21.6, 0.14, 2.24, angle(p), 0xd2d7e5);
    for (let x = -9; x <= 9; x += 1.5) s.put(s.solid, position(p, x, y), 0.1, 1.85, 2.04, angle(p), 0xa6adbb);
  }
}

export function makeCity(
  scene: T.Scene,
  track: Track,
  light: Light,
  glow: T.Texture,
  reflections: Reflections,
  quality: Quality,
  mobile: boolean,
) {
  const preset = presets[quality];
  const fast = quality === 'Performance';
  const { city } = track.layout;
  const tokyo = city === 'Tokyo',
    miami = city === 'Miami',
    night = light === 'Night';
  const centre = new T.Box3().setFromPoints(track.frames.map((p) => position(p))).getCenter(new T.Vector3());
  const world = environment(scene, light, miami ? -0.29 : 0.18, centre, preset.shadowSize);
  const rand = randomSource(track.length);
  const s = new Streets();
  road(scene, track, light, s, reflections, quality);
  const facadeScale = mobile ? mobilePresets[quality].facadeScale : 1;
  const facades = [0, 1, 2].map((i) => facade(light, i, !tokyo, facadeScale, mobile && fast));
  const { material: leaves, frond } = palmLeaves();
  const tree = canopy(light);
  const plane = new T.PlaneGeometry();
  function plant(base: T.Vector3, height: number, width: number, yaw: number) {
    const pos = base.clone().addScaledVector(up, height * 0.5);
    const color = rand() > 0.5 ? 0xb3c6b5 : 0xfff4d4;
    s.put(tree, pos, width, height, 1, yaw, color, plane);
    if (!fast) s.put(tree, pos, width, height, 1, yaw + Math.PI * 0.5, color, plane);
  }
  function palm(base: T.Vector3) {
    const crown = base.clone().add(new T.Vector3(rand() * 1.5, 7 + rand() * 5, 0));
    s.beam(s.solid, base, crown, 0.34, 0x80644b);
    const fronds = fast ? 5 : quality === 'Balanced' ? 7 : 10;
    for (let j = 0; j < fronds; j++)
      s.put(
        leaves,
        crown,
        0.85 + rand() * 0.45,
        0.4 + rand() * 1.6,
        1,
        (Math.PI * 2 * j) / fronds + rand() * 0.3,
        j % 2 ? 0x567a36 : 0x96ac4d,
        frond,
      );
  }

  const flag = surface(
    texture(128, 384, (c) => {
      c.fillStyle = tokyo ? '#142947' : miami ? '#02728d' : '#1645a7';
      c.fillRect(0, 0, 128, 384);
      c.fillStyle = '#ff6125';
      c.fillRect(0, 0, 128, 55);
      c.fillStyle = 'white';
      c.translate(80, 360);
      c.rotate(-Math.PI / 2);
      c.font = 'italic 900 42px Arial';
      c.fillText('OVERDRIVE', 0, 0, 288);
    }),
  );
  const fence = new T.MeshLambertMaterial({
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    map: texture(256, 128, (c) => {
      c.strokeStyle = '#464a52aa';
      c.lineWidth = 1.4;
      for (let x = -128; x < 384; x += 12) {
        c.beginPath();
        c.moveTo(x, 0);
        c.lineTo(x + 128, 128);
        c.moveTo(x, 0);
        c.lineTo(x - 128, 128);
        c.stroke();
      }
      c.fillStyle = '#595a58';
      c.fillRect(0, 0, 4, 128);
      c.fillRect(0, 0, 256, 3);
      c.fillRect(0, 117, 256, 3);
    }),
  });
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
        c.strokeStyle = '#ff7519';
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
  const cliffs = city === 'Monaco' ? hillside() : undefined;
  const rock = new T.SphereGeometry(1, fast ? 12 : 36, fast ? 6 : 18);
  if (cliffs) {
    const vertices = rock.attributes.position;
    const v = new T.Vector3();
    for (let i = 0; i < vertices.count; i++) {
      v.fromBufferAttribute(vertices, i);
      const { x, y, z } = v;
      const r =
        1 +
        0.035 * Math.sin(17 * x + 2 * z) +
        0.086 * Math.cos(6 * y - 7 * x + 2 * z) +
        0.025 * Math.sin(23 * z + 14 * y);
      vertices.setXYZ(i, x * r, y * r, z * r);
    }
    rock.computeVertexNormals();
  }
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
      for (let y = 4; y < h; y += fast ? 12 : 4)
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
      for (let row = 0; row < preset.buildingRows; row++) {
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
      if (cliffs) {
        const rockBase = position(p, side * (130 + rand() * 105));
        if (!nearRoad(rockBase, 99))
          s.put(cliffs, rockBase, 84, 60 + rand() * 125, 84, yaw, rand() > 0.5 ? 0xc2d5ac : 0xf4efdf, rock);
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
  } else if (cliffs) {
    for (let i = 0; i < 29; i++) {
      const p = new T.Vector3(shore * (160 + rand() * 100), -4, -520 + i * 19);
      if (nearRoad(p, 120)) continue;
      s.put(cliffs, p, 90, rand() * 95 + 44, 97, rand(), i % 3 ? 0xeaf2dc : 0xf6e6d7, rock);
      building(p.clone().add(new T.Vector3(-shore * 90, 0, 0)), 21, 22 + rand() * 24, 0);
    }
  }
  if (miami || tokyo) suspension(s, track, 106);
  // Follow the same road sections as the barriers so the pavement doesn't
  // poke through the asphalt on the inside of steep bends.
  const pavement = new T.MeshLambertMaterial({ color: 0x60616a, side: T.DoubleSide });
  for (const side of [-1, 1]) {
    const inland = (d: number) => !seaSide(d, side);
    ribbon(scene, track, pavement, side * 9.5, -0.05, side * 22.5, -0.05, 12, inland);
    ribbon(scene, track, pavement, side * 22.5, -0.05, side * 22.5, -8, 12, inland);
    if (miami) {
      const sand = new T.MeshLambertMaterial({ color: 0xcbbda1, side: T.DoubleSide });
      ribbon(scene, track, sand, side * 9.5, -0.05, side * 18.5, -0.05, 12, (d) => seaSide(d, side));
      ribbon(scene, track, sand, side * 18.5, -0.05, side * 18.5, -8, 12, (d) => seaSide(d, side));
    }
  }
  for (let d = 0; d < track.length; d += 12) {
    const p = track.at(d),
      yaw = angle(p);
    for (const side of [-1, 1]) {
      if (!seaSide(d, side)) {
        if (!tokyo && d % 24 === 0) palm(position(p, side * 14, -0.7));
        if ((!miami || d % 36 === 0) && (!fast || d % 24 === 0)) {
          const h = 8 + rand() * 7;
          plant(position(p, side * (14 + rand() * 4), -0.5), h, h * (0.69 + rand() * 0.37), yaw);
        }
        if (!fast)
          for (const t of quality === 'High' ? [-3, 3] : [0])
            plant(position(track.at(d + t), side * 13.6, -1.3), 4 + rand() * 2, 7, yaw);
      } else if (miami) {
        if (!fast || d % 24 === 0) palm(position(p, side * 14, -0.7));
      }
      if (!fast && !seaSide(d, side) && (d < 80 || d > track.length - 75 || Math.abs(p.turn) > 0.006)) {
        for (const delta of [-4, 0, 4]) {
          const f = track.at(d + delta);
          s.put(fence, position(f, side * 9.39, 1.91), 4.1, 2.04, 1, angle(f) + Math.PI / 2, white, plane);
        }
      }
      if (d % 60 === 12 && (d < 80 || !seaSide(d, side))) {
        const pole = track.at(d + 6);
        const flagAngle = angle(pole) - side * 0.85;
        s.put(s.solid, position(pole, side * 10.16, 3.23), 0.081, 6.46, 0.081, angle(pole), 0x424951);
        s.put(
          flag,
          position(pole, side * 10.16, 4.58).add(
            new T.Vector3(side * 0.688, 0, 0).applyAxisAngle(up, flagAngle),
          ),
          1.36,
          4.08,
          1,
          flagAngle,
          white,
          plane,
        );
      }
      if (side * p.turn < -0.007) {
        s.put(arrows[side < 0 ? 1 : 0], position(p, side * 9.6, 2.26), 5.5, 2.61, 0.22, yaw - side * 0.78);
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
  s.flush(scene, mobile);
  return world;
}
