import * as T from "three";
import { nodes, pod, V, water, cavern } from "./reef";
export const fleet = [
  ["Kestrel", "#ffab34", "Balanced"],
  ["Manta", "#42ebde", "Agile"],
  ["Orca", "#ff695e", "Fast"],
];
const sphere = new T.SphereGeometry(1, 20, 14);
function oval(
  parent: T.Object3D,
  color: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  l: number,
  lit = false,
) {
  const m = new T.Mesh(
    sphere,
    lit
      ? new T.MeshBasicMaterial({ color })
      : new T.MeshPhongMaterial({ color, shininess: 55 }),
  );
  m.position.set(x, y, z);
  m.scale.set(w, h, l);
  parent.add(m);
  return m;
}
const canvas = document.createElement("canvas");
canvas.width = canvas.height = 64;
const ctx = canvas.getContext("2d")!;
const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
g.addColorStop(0, "white");
g.addColorStop(0.25, "#ffffff66");
g.addColorStop(1, "#ffffff00");
ctx.fillStyle = g;
ctx.fillRect(0, 0, 64, 64);
const halo = new T.CanvasTexture(canvas);
function glow(
  parent: T.Object3D,
  c: string,
  x: number,
  y: number,
  z: number,
  size: number,
) {
  const s = new T.Sprite(
    new T.SpriteMaterial({
      map: halo,
      color: c,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  s.position.set(x, y, z);
  s.scale.setScalar(size);
  parent.add(s);
}
export function vessel(id: number) {
  const sub = new T.Group(),
    paint = fleet[id][1],
    dark = "#172539";
  oval(sub, paint, 0, 0, 0, id === 1 ? 1.28 : 1, 0.76, id === 2 ? 2.3 : 1.8);
  oval(sub, dark, 0, 0.29, -0.65, 0.88, 0.69, 1.07);
  oval(sub, "#1985ae", 0, 0.34, -0.71, 0.83, 0.67, 1.05);
  oval(sub, dark, 0, 0, 1.4, 0.6, 0.54, 0.53);
  oval(sub, paint, 0, 0.59, 1.1, 0.09, 0.61, 0.46).rotation.x = 0.36;
  for (const k of [-1, 1]) {
    const x = k * (id === 1 ? 1.72 : 1.12);
    oval(sub, paint, x * 0.68, 0, 0.45, 0.96, 0.11, 0.58);
    oval(sub, dark, x, 0, 0.52, 0.37, 0.37, 1.08);
    oval(sub, paint, x, 0, 0.3, 0.39, 0.39, 0.85);
    oval(sub, "#74ffff", x, 0, 1.54, 0.25, 0.25, 0.09, true);
    glow(sub, "#1cfeff", x, 0, 1.73, 1.6);
    oval(sub, "#fffedd", k * 0.58, -0.16, -1.41, 0.17, 0.14, 0.14, true);
  }
  sub.add(new T.PointLight(0xffefda, 32, 9));
  sub.children.at(-1)!.position.set(0, 3, 2);
  return sub;
}
export function ocean(scene: T.Scene) {
  scene.background = new T.Color(0x032238);
  scene.fog = new T.FogExp2(0x043351, 0.043);
  scene.add(cavern(), new T.HemisphereLight(0x87dcff, 0x7261ab, 0.83));
  const motes: number[] = [],
    update: ((t: number) => void)[] = [];
  const crystals = new T.InstancedMesh(
    new T.OctahedronGeometry(),
    new T.MeshBasicMaterial(),
    1800,
  );
  const dummy = new T.Object3D();
  let count = 0;
  const lights: T.PointLight[] = [];
  nodes.forEach((n, i) => {
    const color = ["#38ffed", "#f979ff", "#78aaff"][i % 3];
    const light = new T.PointLight(color, 320, 31);
    light.position.copy(n).add(new V(0, 7, 0));
    // Only nearby lights are needed as the pilot moves.
    lights.push(light);
    scene.add(light);
    for (let j = 0; j < 550; j++)
      motes.push(
        n.x + Math.random() * 44 - 22,
        n.y + Math.random() * 44 - 22,
        n.z + Math.random() * 44 - 22,
      );
    for (let j = 0; j < 22; j++) {
      const dir = new V().randomDirection();
      const p = n.clone();
      while (water(p) > 0) p.addScaledVector(dir, 0.55);
      if (n.distanceTo(p) > 23) continue;
      glow(scene, color, p.x - dir.x, p.y - dir.y, p.z - dir.z, 5);
      for (let k = 0; k < 6; k++) {
        dummy.position
          .copy(p)
          .add(new V().randomDirection().multiplyScalar(1.15));
        dummy.quaternion
          .setFromUnitVectors(new V(0, 1, 0), dir)
          .multiply(
            new T.Quaternion().setFromEuler(
              new T.Euler(Math.random() - 0.5, 0, Math.random() - 0.5),
            ),
          );
        dummy.scale.set(0.27, 0.7 + Math.random() * 2.4, 0.27);
        dummy.updateMatrix();
        crystals.setMatrixAt(count, dummy.matrix);
        crystals.setColorAt(
          count++,
          new T.Color(color).multiplyScalar(0.35 + Math.random() * 0.65),
        );
      }
    }
    for (let j = 0; j < 4; j++) {
      const jelly = new T.Group();
      scene.add(jelly);
      const bell = oval(jelly, color, 0, 0, 0, 0.85, 0.58, 0.85, true);
      bell.material.transparent = true;
      bell.material.opacity = 0.54;
      oval(jelly, "#fffaff", 0, -0.06, 0, 0.42, 0.28, 0.42, true);
      glow(jelly, color, 0, 0, 0, 4);
      for (let k = 0; k < 6; k++) {
        const curve = new T.CatmullRomCurve3(
          Array.from(
            { length: 7 },
            (_, l) =>
              new V(
                0.51 * Math.cos(k * 1.05) + 0.13 * Math.sin(l + k),
                -0.15 - l * 0.32,
                0.51 * Math.sin(k * 1.05),
              ),
          ),
        );
        jelly.add(
          new T.Mesh(
            new T.TubeGeometry(curve, 14, 0.027, 4),
            new T.MeshBasicMaterial({ color }),
          ),
        );
      }
      update.push((t) => {
        const a = j * 1.6 + i + t * 0.085;
        jelly.position.set(
          n.x + Math.cos(a) * 9,
          n.y + Math.sin(t + j) * 1.1 + j * 2 - 2,
          n.z + Math.sin(a) * 9,
        );
        jelly.scale
          .set(1, 1 + 0.19 * Math.sin(t * 2 + j), 1)
          .multiplyScalar(0.55 + j * 0.15);
      });
    }
    const dragon = new T.Group();
    scene.add(dragon);
    const spine = Array.from({ length: 17 }, (_, k) => {
      const r = 0.18 + 0.54 * Math.sin((Math.PI * (k + 2)) / 19);
      const b = oval(dragon, "#19506a", 0, 0, k * 0.68, r, r * 0.85, 0.82);
      oval(b, color, 0, 0.82, 0, 0.16, 0.26, 0.45, true);
      return b;
    });
    for (const k of [-1, 1]) {
      oval(spine[0], color, k * 0.8, 0.2, -0.48, 0.24, 0.28, 0.2, true);
      oval(spine[0], "#275877", k * 0.8, 0.7, 0.55, 0.18, 0.22, 1).rotation.x =
        -0.55;
      oval(spine[6], "#247993", k * 1.6, 0, 0.6, 2.1, 0.14, 0.72).rotation.y =
        -k * 0.55;
    }
    update.push((t) => {
      const a = t * 0.19 + i;
      dragon.position.set(
        n.x + Math.sin(a) * 10,
        n.y + 4 + Math.sin(t * 0.7),
        n.z - 10 * Math.cos(a),
      );
      dragon.rotation.y = -a - Math.PI / 2;
      spine.forEach((b, k) => {
        b.position.x = Math.sin(t * 2 - k * 0.52) * (0.22 + k * 0.048);
        b.position.y = Math.sin(t - k * 0.34) * 0.38;
      });
    });
  });
  crystals.count = count;
  scene.add(crystals);
  const dust = new T.Points(
    new T.BufferGeometry().setAttribute(
      "position",
      new T.Float32BufferAttribute(motes, 3),
    ),
    new T.PointsMaterial({
      size: 0.065,
      color: 0x95feff,
      transparent: true,
      opacity: 0.65,
    }),
  );
  scene.add(dust);
  const capsule = new T.Group();
  scene.add(capsule);
  capsule.position.copy(pod);
  oval(capsule, "#ff7821", 0, 0, 0, 1.6, 2.45, 1.6);
  oval(capsule, "#122437", 0, 0.3, 0, 1.72, 1.51, 1.72);
  for (const k of [-1, 1])
    oval(capsule, "#fff493", 0, k * 1.26, 0, 1.64, 0.13, 1.64, true);
  glow(capsule, "#ffaf37", 0, 2.5, 0, 6);
  return (t: number, p: T.Vector3) => {
    lights.sort(
      (a, b) =>
        a.position.distanceToSquared(p) - b.position.distanceToSquared(p),
    );
    lights.forEach((l, i) => (l.visible = i < 3));
    dust.position.y = Math.sin(t * 0.18);
    update.forEach((fn) => fn(t));
  };
}
