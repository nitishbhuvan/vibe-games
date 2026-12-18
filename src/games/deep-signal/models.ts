import * as T from "three";
import { V } from "./reef";

export const fleet = [
  ["Kestrel", "#ffac27", "Balanced"],
  ["Manta", "#19e1cb", "Agile"],
  ["Orca", "#ff5b45", "Fast"],
];
type Point = [number, number, number];
const metallic = (color: string, metalness = 0.35, roughness = 0.32) =>
  new T.MeshStandardMaterial({ color, metalness, roughness });
const enamel = (color: string) => new T.MeshBasicMaterial({ color });
const axis = new V(0, 1, 0);
function part(
  parent: T.Object3D,
  geo: T.BufferGeometry,
  mat: T.Material,
  at: Point,
) {
  const obj = new T.Mesh(geo, mat);
  obj.position.set(...at);
  parent.add(obj);
  return obj;
}
function ring(
  parent: T.Object3D,
  mat: T.Material,
  at: Point,
  r: number,
  t: number,
) {
  return part(parent, new T.TorusGeometry(r, t, 8, 48), mat, at);
}
function tube(parent: T.Object3D, mat: T.Material, points: Point[], r: number) {
  const line = new T.CatmullRomCurve3(points.map((p) => new V(...p)));
  return part(parent, new T.TubeGeometry(line, 24, r, 7), mat, [0, 0, 0]);
}
function drum(
  parent: T.Object3D,
  mat: T.Material,
  at: Point,
  r: number,
  h: number,
) {
  const m = part(parent, new T.CylinderGeometry(r, r, h, 36), mat, at);
  m.rotation.x = Math.PI / 2;
  return m;
}
function shell(
  parent: T.Object3D,
  mat: T.Material,
  at: Point,
  profile: number[][],
) {
  const m = part(
    parent,
    new T.LatheGeometry(
      profile.map(([z, r]) => new T.Vector2(r, z)),
      48,
    ),
    mat,
    at,
  );
  m.rotation.x = Math.PI / 2;
  return m;
}
function badge(text: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#101c27";
  ctx.fillRect(0, 0, 512, 128);
  ctx.font = "bold 70px monospace";
  ctx.textAlign = "center";
  ctx.fillStyle = "#efffff";
  ctx.fillText(text, 256, 88);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return new T.MeshBasicMaterial({ map });
}

export function vessel(id: number) {
  const ship = new T.Group(),
    hull = metallic(fleet[id][1], 0.23, 0.29),
    graphite = metallic("#192638"),
    silver = metallic("#9cbdc8", 0.59),
    rubber = metallic("#07121b", 0.06, 0.64);
  const lamp = enamel("#ceffff"),
    trim = enamel("#29dfff");
  const width = [1.27, 1.8, 1.11][id];
  const body = new T.Group();
  ship.add(body);
  body.scale.set(id === 1 ? 1.21 : 1, id === 1 ? 0.82 : 1, id === 2 ? 1.21 : 1);
  shell(
    body,
    hull,
    [0, 0, 0],
    [
      [-1.32, 0.56],
      [-1.16, 0.77],
      [-0.88, 0.88],
      [-0.38, 0.95],
      [0.6, 0.88],
      [1.2, 0.69],
      [1.6, 0.46],
      [1.6, 0],
    ],
  ).scale.z = 0.88;
  const glass = new T.MeshPhysicalMaterial({
    color: 0x064c69,
    metalness: 0.44,
    roughness: 0.12,
    clearcoat: 1,
    clearcoatRoughness: 0.09,
  });
  shell(
    body,
    glass,
    [0, 0.08, 0],
    [
      [-1.99, 0],
      [-1.96, 0.2],
      [-1.87, 0.39],
      [-1.72, 0.57],
      [-1.52, 0.71],
      [-1.29, 0.8],
      [-1.06, 0.84],
    ],
  );
  ring(body, graphite, [0, 0.08, -1.065], 0.831, 0.074);
  ring(body, silver, [0, 0.08, -1.11], 0.834, 0.022);
  ring(body, trim, [0, 0.08, -1.15], 0.824, 0.012);
  for (const z of [-0.55, 0.52]) {
    const r = z < 0 ? 0.94 : 0.9;
    ring(body, graphite, [0, 0, z], r, 0.033).scale.y = 0.88;
    ring(body, silver, [0, 0, z + 0.05], r, 0.013).scale.y = 0.88;
  }
  // Dorsal navigation mast, hatch and aft pressure door.
  drum(body, graphite, [0, 0, 1.56], 0.465, 0.19);
  ring(body, silver, [0, 0, 1.66], 0.405, 0.03);
  ring(body, trim, [0, 0, 1.69], 0.315, 0.017);
  part(
    body,
    new T.PlaneGeometry(0.52, 0.13),
    badge("DS–0" + (id + 1)),
    [0, 0, 1.7],
  );
  part(body, new T.BoxGeometry(0.43, 0.28, 0.78), graphite, [0, 0.8, 0.18]);
  part(body, new T.BoxGeometry(0.48, 0.09, 0.83), hull, [0, 0.97, 0.18]);
  part(body, new T.BoxGeometry(0.34, 0.047, 0.07), lamp, [0, 0.89, 0.58]);
  tube(
    body,
    silver,
    [
      [0, 0.94, 0.13],
      [0, 1.24, 0.13],
      [0, 1.29, 0.02],
      [0, 1.29, -0.15],
    ],
    0.044,
  );
  drum(body, graphite, [0, 1.29, -0.16], 0.085, 0.16);
  drum(body, trim, [0, 1.29, -0.25], 0.063, 0.023);
  for (const k of [-1, 1]) {
    const x = width * k;
    const fin = part(ship, new T.BoxGeometry(width, 0.12, 0.81), graphite, [
      x * 0.65,
      0,
      0.37,
    ]);
    fin.rotation.y = -k * 0.25;
    tube(
      ship,
      silver,
      [
        [0.6 * k, -0.44, 0.1],
        [x * 0.92, -0.66, 0.45],
        [x, -0.3, 0.74],
      ],
      0.047,
    );
    tube(
      body,
      graphite,
      [
        [0.47 * k, -0.48, -1.63],
        [0.72 * k, -0.71, -1.13],
        [0.72 * k, -0.74, 0.9],
        [0.37 * k, -0.44, 1.53],
      ],
      0.055,
    );
    tube(
      body,
      silver,
      [
        [0.44 * k, 0.64, -1.19],
        [0.56 * k, 0.82, -0.68],
        [0.54 * k, 0.74, 0.57],
        [0.34 * k, 0.54, 1.3],
      ],
      0.034,
    );
    tube(
      body,
      graphite,
      [
        [0.42 * k, 0.74, -1.08],
        [0.41 * k, 0.6, -1.58],
        [0.34 * k, 0.05, -1.91],
        [0.35 * k, -0.53, -1.65],
      ],
      0.022,
    );
    drum(body, graphite, [k * 0.61, -0.41, -1.54], 0.176, 0.21);
    drum(body, lamp, [k * 0.61, -0.41, -1.655], 0.131, 0.045);
    glow(body, "#bffbff", k * 0.61, -0.41, -1.71, 1.14, 0.85);
    for (let j = 0; j < 6; j++) {
      const vent = part(body, new T.BoxGeometry(0.21, 0.042, 0.051), graphite, [
        k * 0.387,
        0.655 - j * 0.011,
        0.66 + j * 0.095,
      ]);
      vent.rotation.z = -k * 0.58;
    }
    // Separate nacelles with ducted impellers, cowling, running lights and struts.
    shell(
      ship,
      hull,
      [x, 0, 0],
      [
        [-1, 0.001],
        [-0.95, 0.16],
        [-0.72, 0.29],
        [-0.34, 0.345],
        [0.82, 0.39],
        [1.21, 0.42],
        [1.21, 0],
      ],
    );
    for (const z of [-0.37, 0.68, 1.11])
      ring(
        ship,
        graphite,
        [x, 0, z],
        z < 0 ? 0.344 : z < 1 ? 0.386 : 0.413,
        0.026,
      );
    drum(ship, graphite, [x, 0, 1.26], 0.456, 0.28);
    drum(ship, rubber, [x, 0, 1.408], 0.427, 0.035);
    ring(ship, silver, [x, 0, 1.414], 0.453, 0.021);
    ring(ship, trim, [x, 0, 1.438], 0.36, 0.032);
    const rotor = new T.Group();
    ship.add(rotor);
    rotor.position.set(x, 0, 1.44);
    rotor.name = "rotor";
    for (let j = 0; j < 8; j++) {
      const a = (j * Math.PI) / 4;
      const blade = part(
        rotor,
        new T.BoxGeometry(0.285, 0.075, 0.025),
        silver,
        [Math.cos(a) * 0.185, Math.sin(a) * 0.185, 0],
      );
      blade.rotation.set(0.38, 0, a + 0.52, "ZXY");
    }
    drum(rotor, graphite, [0, 0, 0.025], 0.117, 0.073);
    drum(rotor, lamp, [0, 0, 0.065], 0.055, 0.013);
    glow(ship, "#16deff", x, 0, 1.52, 1.74, 0.57);
    const light = k === 1 ? "#44ffbc" : "#ff4847";
    part(ship, new T.BoxGeometry(0.091, 0.053, 0.28), enamel(light), [
      x,
      0.393,
      0.62,
    ]);
    glow(ship, light, x, 0.44, 0.62, 0.54, 0.7);
  }
  return ship;
}

export function rescuePod() {
  const group = new T.Group();
  const dark = metallic("#192739"),
    panel = metallic("#ff8624"),
    light = enamel("#fff5ad");
  const shellBody = shell(
    group,
    panel,
    [0, 0, 0],
    [
      [-2.55, 0],
      [-2.31, 0.85],
      [-1.48, 1.33],
      [1.36, 1.34],
      [2.12, 0.9],
      [2.37, 0],
    ],
  );
  shellBody.rotation.x = 0;
  for (const y of [-1.56, 1.42]) {
    ring(group, dark, [0, y, 0], 1.32, 0.18).rotation.x = Math.PI / 2;
    ring(group, light, [0, y, 0], 1.5, 0.04).rotation.x = Math.PI / 2;
  }
  for (let i = 0; i < 4; i++) {
    const port = new T.Group();
    group.add(port);
    port.rotation.y = (i * Math.PI) / 2;
    drum(port, dark, [0, 0.36, 1.23], 0.72, 0.24);
    ring(port, light, [0, 0.36, 1.38], 0.63, 0.046);
    part(port, new T.BoxGeometry(0.65, 0.17, 0.13), light, [0, -0.73, 1.35]);
    part(port, new T.BoxGeometry(0.17, 0.65, 0.13), light, [0, -0.73, 1.35]);
  }
  glow(group, "#ffa63b", 0, 2.5, 0, 9, 1);
  return group;
}

// A soft additive halo for luminous tissue and the vehicle lights.
const lens = document.createElement("canvas");
lens.width = lens.height = 128;
const context = lens.getContext("2d")!;
const radial = context.createRadialGradient(64, 64, 0, 64, 64, 64);
for (const [i, c] of [
  "#ffffffff",
  "#ffffff60",
  "#ffffff24",
  "#ffffff0b",
  "#ffffff00",
].entries())
  radial.addColorStop(i / 4, c);
context.fillStyle = radial;
context.fillRect(0, 0, 128, 128);
const spriteMap = new T.CanvasTexture(lens);
export function glow(
  parent: T.Object3D,
  color: string,
  x: number,
  y: number,
  z: number,
  size: number,
  opacity: number,
) {
  const s = new T.Sprite(
    new T.SpriteMaterial({
      map: spriteMap,
      color,
      depthWrite: false,
      blending: T.AdditiveBlending,
      opacity,
    }),
  );
  s.position.set(x, y, z);
  s.scale.setScalar(size);
  parent.add(s);
  return s;
}

export function orient(direction: T.Vector3) {
  return new T.Quaternion().setFromUnitVectors(axis, direction);
}
