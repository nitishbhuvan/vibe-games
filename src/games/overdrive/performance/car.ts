import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { texture } from '../paint.ts';

// Ring sections from nose to tail. The shoulders swell above the wheel wells.
type Section = [z: number, width: number, shoulder: number, centre: number];
function shell(sections: Section[], canopy = false) {
  const positions: number[] = [],
    indices: number[] = [];
  for (const [i, [z, w, high, mid]] of sections.entries()) {
    const profile = canopy
      ? [
          [1, 0.69],
          [0.94, 0.79],
          [0.79, high],
          [0.7, mid - 0.035],
          [0.54, mid],
          [0, mid + 0.025],
        ]
      : [
          [0.78, 0.135],
          [0.95, 0.19],
          [0.98, 0.33],
          [0.99, 0.48],
          [1, high - 0.09],
          [0.96, high],
          [0.81, high + 0.02],
          [0.68, mid + 0.035],
          [0.41, mid],
          [0, mid],
        ];
    const ring = profile.concat(
      profile
        .slice(0, -1)
        .reverse()
        .map(([x, y]) => [-x, y]),
    );
    const n = ring.length;
    ring.forEach(([x, y], j) => {
      positions.push(x * w, y, z);
      if (i > 0 && j > 0) {
        const k = i * n + j;
        indices.push(k - n - 1, k - 1, k, k - n - 1, k, k - n);
      }
    });
    if (i === 0 || i === sections.length - 1) {
      for (let j = 2; j < n; j++) indices.push(i * n, i * n + j - 1, i * n + j);
    }
  }
  const mesh = new T.BufferGeometry();
  mesh.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  mesh.setIndex(indices);
  mesh.computeVertexNormals();
  return mesh;
}

export function makeCar(color: number, envMap: T.Texture, glow: T.Texture, player: boolean) {
  const group = new T.Group();
  const paint = new T.MeshPhongMaterial({
    color,
    specular: 0xffded0,
    shininess: 34,
    envMap,
    reflectivity: 0.32,
    combine: T.AddOperation,
    side: T.DoubleSide,
  });
  const window = new T.MeshPhongMaterial({
    color: 0x040b17,
    envMap,
    reflectivity: 0.45,
    combine: T.AddOperation,
    side: T.DoubleSide,
  });
  const carbon = new T.MeshPhongMaterial({ color: 0x11141e, specular: 0x595964, shininess: 50 });
  const chrome = new T.MeshPhongMaterial({ color: 0x9295a2, envMap, reflectivity: 0.8 });
  const tyre = new T.MeshLambertMaterial({ color: 0x090a0e });
  const led = new T.MeshBasicMaterial({ color: 0xff0728 });
  const white = new T.MeshBasicMaterial({ color: 0xffdac4 });
  const pieces = new Map<T.Material, T.BufferGeometry[]>();
  function add(mat: T.Material, g: T.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    if (!pieces.has(mat)) pieces.set(mat, []);
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    g.deleteAttribute('uv');
    pieces.get(mat)!.push(g);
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
  ) {
    add(mat, new T.BoxGeometry(w, h, d), x, y, z, rx, ry, rz);
  }
  add(
    paint,
    shell([
      [-2.32, 0.78, 0.45, 0.44],
      [-2.18, 0.97, 0.57, 0.52],
      [-1.75, 1.02, 0.74, 0.61],
      [-1.36, 1.04, 0.825, 0.67],
      [-0.85, 1, 0.78, 0.69],
      [-0.15, 0.97, 0.73, 0.735],
      [0.5, 1, 0.77, 0.74],
      [1.12, 1.065, 0.865, 0.76],
      [1.55, 1.085, 0.88, 0.77],
      [2.04, 1.05, 0.83, 0.785],
      [2.28, 0.98, 0.8, 0.785],
    ]),
  );
  add(
    window,
    shell(
      [
        [-1.17, 0.83, 0.72, 0.73],
        [-0.47, 0.89, 1.09, 1.19],
        [-0.17, 0.89, 1.17, 1.265],
        [0.41, 0.9, 1.17, 1.26],
        [0.7, 0.91, 1.105, 1.2],
        [1.68, 0.82, 0.79, 0.82],
      ],
      true,
    ),
  );
  box(paint, 1.23, 0.046, 0.77, 0, 1.274, 0.1);
  box(carbon, 2.05, 0.085, 4.44, 0, 0.155, 0);
  box(carbon, 1.96, 0.235, 0.08, 0, 0.606, 2.29);
  box(carbon, 1.84, 0.2, 0.15, 0, 0.24, 2.27);
  box(carbon, 2.05, 0.052, 0.29, 0, 0.135, 2.24);
  box(led, 1.9, 0.042, 0.035, 0, 0.673, 2.344);
  for (let i = -4; i <= 4; i++) box(carbon, 0.028, 0.135, 0.24, i * 0.144, 0.16, 2.29, -0.28);
  for (let i = 0; i < 5; i++) box(carbon, 1.16, 0.03, 0.075, 0, 1.046 - i * 0.043, 1.16 + i * 0.113, 0.32);
  for (const side of [-1, 1]) {
    box(paint, 0.085, 0.1, 1.27, side * 0.655, 1.01, 1.155, 0.4, side * 0.1);
    box(carbon, 0.23, 0.045, 0.08, side * 0.925, 0.86, -0.555, 0, 0, side * 0.28);
    box(paint, 0.17, 0.086, 0.18, side * 1.073, 0.913, -0.56, 0, -side * 0.32);
    box(carbon, 0.09, 0.23, 0.41, side * 0.987, 0.46, 0.7, 0.5);
    box(white, 0.55, 0.06, 0.12, side * 0.67, 0.543, -2.146, -0.24, -side * 0.31, side * 0.12);
    box(led, 0.53, 0.087, 0.04, side * 0.69, 0.611, 2.346, 0, 0, side * 0.13);
    box(white, 0.49, 0.023, 0.042, side * 0.694, 0.613, 2.35, 0, 0, side * 0.13);
    box(carbon, 0.042, 0.2, 0.13, side * 0.61, 0.918, 2.01, -0.36);
    box(carbon, 0.03, 0.125, 0.32, side * 1.062, 1.016, 2.09, 0.12);
    for (const x of [0.73, 0.91]) {
      add(chrome, new T.CylinderGeometry(0.081, 0.081, 0.19, 16), side * x, 0.319, 2.317, Math.PI / 2);
      add(tyre, new T.CylinderGeometry(0.059, 0.059, 0.19, 16), side * x, 0.319, 2.328, Math.PI / 2);
    }
    for (const z of [-1.41, 1.45]) {
      add(tyre, new T.CylinderGeometry(0.389, 0.389, 0.305, 24), side * 0.941, 0.388, z, 0, 0, Math.PI / 2);
      add(
        chrome,
        new T.CylinderGeometry(0.286, 0.286, 0.31, 24),
        side * 0.941,
        0.388,
        z,
        0,
        0,
        Math.PI / 2,
      );
      add(
        carbon,
        new T.CylinderGeometry(0.258, 0.258, 0.315, 24),
        side * 0.941,
        0.388,
        z,
        0,
        0,
        Math.PI / 2,
      );
      if (player)
        for (let j = 0; j < 5; j++) box(chrome, 0.02, 0.51, 0.019, side * 1.1, 0.388, z, (j * Math.PI) / 5);
    }
  }
  box(carbon, 2.15, 0.052, 0.29, 0, 1.022, 2.077, 0.105);
  for (const [material, parts] of pieces) {
    group.add(new T.Mesh(mergeGeometries(parts), material));
    parts.forEach((p) => p.dispose());
  }

  const plate = texture(256, 76, (c) => {
    c.fillStyle = '#161824';
    c.fillRect(0, 0, 256, 76);
    c.fillStyle = '#ffffff';
    c.textAlign = 'center';
    c.font = 'italic bold 42px Arial';
    c.fillText('OVERDRIVE', 128, 55);
  });
  const badge = new T.Mesh(new T.PlaneGeometry(0.5, 0.148), new T.MeshBasicMaterial({ map: plate }));
  badge.position.set(0, 0.444, 2.355);
  group.add(badge);
  const shadowMap = texture(128, 256, (c) => {
    c.fillStyle = 'black';
    c.filter = 'blur(7px)';
    c.fillRect(18, 22, 92, 216);
  });
  const shadow = new T.Mesh(
    new T.PlaneGeometry(3.75, 6.32),
    new T.MeshBasicMaterial({ map: shadowMap, transparent: true, opacity: 0.88, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.055;
  group.add(shadow);

  const tail = new T.SpriteMaterial({
    map: glow,
    color: 0xff0c03,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  const flames = new T.Group();
  group.add(flames);
  for (const side of [-1, 1]) {
    const flare = new T.Sprite(tail);
    flare.position.set(0.68 * side, 0.62, 2.42);
    flare.scale.set(1.95, 0.87, 1);
    group.add(flare);
    const pool = new T.Mesh(
      new T.PlaneGeometry(1.6, 2.8),
      new T.MeshBasicMaterial({
        map: glow,
        color: 0xff1d12,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0.68 * side, 0.046, 2.75);
    group.add(pool);
    if (player) {
      const ice = new T.Sprite(
        new T.SpriteMaterial({
          map: glow,
          color: 0x26deff,
          blending: T.AdditiveBlending,
          depthWrite: false,
        }),
      );
      ice.scale.setScalar(1.55);
      ice.position.set(side * 0.82, 0.32, 2.73);
      flames.add(ice);
      const jet = new T.Mesh(
        new T.ConeGeometry(0.112, 1.3, 10),
        new T.MeshBasicMaterial({ color: 0x8afaff }),
      );
      jet.position.set(side * 0.82, 0.319, 2.99);
      jet.rotation.x = Math.PI / 2;
      flames.add(jet);
    }
  }
  return { group, tail, flames };
}
