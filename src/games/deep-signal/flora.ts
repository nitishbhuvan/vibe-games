import * as T from "three";
import { V } from "./reef";
import { orient } from "./models";

// Parametric strips share vertices along the length of each frond.
export class Garden {
  xyz: number[] = [];
  colors: number[] = [];
  triangles: number[] = [];
  surface(
    rows: number,
    columns: number,
    point: (u: number, v: number) => [T.Vector3, T.Color],
  ) {
    const first = this.xyz.length / 3;
    for (let r = 0; r <= rows; r++)
      for (let c = 0; c <= columns; c++) {
        const [position, color] = point(r / rows, c / columns);
        this.xyz.push(...position.toArray());
        this.colors.push(...color.toArray());
        if (r && c) {
          const k = first + r * (columns + 1) + c;
          this.triangles.push(
            k - columns - 2,
            k - columns - 1,
            k,
            k - columns - 2,
            k,
            k - 1,
          );
        }
      }
  }
  mesh() {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute(
      "position",
      new T.Float32BufferAttribute(this.xyz, 3),
    );
    geometry.setAttribute(
      "color",
      new T.Float32BufferAttribute(this.colors, 3),
    );
    geometry.setIndex(this.triangles);
    return geometry;
  }
}

export function randomStream(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const tau = Math.PI * 2;
function kelp(flower: boolean) {
  const plant = new Garden();
  const rand = randomStream(flower ? 94 : 15);
  for (let j = 0; j < (flower ? 17 : 13); j++) {
    const a = j * 2.4;
    const h = flower ? 0.85 + rand() * 0.75 : 1 + rand() * 2.2;
    const arc = 0.25 + rand() * 1.1;
    plant.surface(9, 2, (u, v) => {
      const radius = arc * u ** 1.5;
      const width =
        (v - 0.5) * Math.sin(u * Math.PI) ** 0.68 * (flower ? 0.27 : 0.38);
      const y =
        h * u - (flower ? 0.42 : 0) * u * u + 0.1 * Math.sin(7 * u + j) * u;
      const p = new V(
        radius + 0.065 * Math.sin(9 * u + j) + Math.abs(width) * 0.7,
        y,
        width,
      ).applyAxisAngle(new V(0, 1, 0), a + 0.48 * u);
      const c = new T.Color(flower ? "#3a125e" : "#061f38").lerp(
        new T.Color(flower ? "#fa59e0" : "#118c81"),
        u ** 2,
      );
      c.lerp(new T.Color(flower ? "#ffddc0" : "#4dffc6"), u ** 9);
      return [p, c.multiplyScalar(v === 0.5 ? 1 : 0.53)];
    });
  }
  return plant.mesh();
}
function fans() {
  const coral = new Garden(),
    rand = randomStream(84);
  function twig(
    p: T.Vector3,
    angle: number,
    r: number,
    length: number,
    level: number,
  ) {
    const end = p
      .clone()
      .add(
        new V(
          Math.sin(angle) * length,
          Math.cos(angle) * length,
          (rand() - 0.5) * 0.34,
        ),
      );
    coral.surface(1, 4, (u, v) => {
      const radius = r * (1 - u * 0.32);
      const q = p
        .clone()
        .lerp(end, u)
        .add(
          new V(
            Math.cos(angle) * Math.sin(tau * v) * radius,
            -Math.sin(angle) * Math.sin(tau * v) * radius,
            Math.cos(tau * v) * radius,
          ),
        );
      const c = new T.Color("#331647").lerp(
        new T.Color("#fa70a9"),
        ((5 - level + u) / 6) ** 2,
      );
      return [q, c.multiplyScalar(0.8 + 0.2 * Math.cos(v * tau))];
    });
    if (level > 0) {
      for (const k of [-1, 1])
        twig(
          end,
          angle * 0.76 + k * (0.25 + rand() * 0.69),
          r * 0.7,
          length * (0.58 + rand() * 0.38),
          level - 1,
        );
    }
  }
  twig(new V(), 0, 0.115, 0.95, 5);
  return coral.mesh();
}
function lanterns() {
  const plant = new Garden(),
    rand = randomStream(44);
  for (let j = 0; j < 10; j++) {
    const a = tau * rand(),
      len = rand() * 1.12 + 0.54,
      radius = 0.12 + rand() * 0.24;
    const base = new V(Math.sin(a) * rand(), 0, Math.cos(a) * rand());
    plant.surface(7, 8, (u, v) => {
      const r =
        radius * [0.4, 0.31, 0.25, 0.35, 0.88, 1, 0.71, 0][Math.round(u * 7)];
      const p = base
        .clone()
        .multiplyScalar(0.65 + 0.65 * u * u)
        .add(new V(r * Math.sin(tau * v), len * u, r * Math.cos(tau * v)));
      const color = new T.Color(
        [
          "#061736",
          "#103f69",
          "#116681",
          "#138991",
          "#15b5be",
          "#46fbe3",
          "#c0ffde",
          "#4fc9db",
        ][Math.round(u * 7)],
      );
      return [p, color.multiplyScalar(0.8 + 0.2 * Math.sin(tau * v))];
    });
  }
  return plant.mesh();
}

export function reefLife(
  scene: T.Scene,
  cave: T.Mesh,
  clock: { value: number },
  daylight: { value: number },
) {
  const groups = [kelp(false), kelp(true), fans(), lanterns()];
  const plants = groups.map(() => [] as T.Matrix4[]);
  const pos = cave.geometry.getAttribute("position"),
    norm = cave.geometry.getAttribute("normal");
  const rand = randomStream(385);
  // Root clusters on actual rock triangles, including the twisting passage walls.
  for (let i = 0; i < pos.count; i += 3) {
    if (rand() > 0.018) continue;
    const n = new V().fromBufferAttribute(norm, i).normalize();
    if (n.y < -0.42 && rand() < 0.85) continue;
    const at = new V().fromBufferAttribute(pos, i).multiply(cave.scale);
    if (at.y > 71) continue;
    const species = Math.floor(rand() * 4);
    for (let j = 0; j < 4; j++) {
      const type = j === 0 ? species : j === 1 ? 0 : Math.floor(rand() * 4);
      const turn = orient(n).multiply(
        new T.Quaternion().setFromAxisAngle(new V(0, 1, 0), rand() * tau),
      );
      const offset = new V(
        (rand() - 0.5) * 1.8,
        -0.41,
        (rand() - 0.5) * 1.8,
      ).applyQuaternion(turn);
      const scale = (j === 0 ? 1.1 : 0.38) + rand() * 0.61;
      plants[type].push(
        new T.Matrix4().compose(
          offset.add(at),
          turn,
          new V(scale, scale, scale),
        ),
      );
    }
  }
  const material = new T.MeshBasicMaterial({
    vertexColors: true,
    side: T.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.clock = clock;
    shader.uniforms.daylight = daylight;
    shader.vertexShader =
      "uniform float clock,daylight;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
      vec3 transformed=position;
      vec3 center=instanceMatrix[3].xyz;
      float tint=.5+.5*sin(center.x*.32+center.z*.21);
      float shade=smoothstep(.18,1.72,position.y);
      vColor.rgb*=mix(vec3(.19,.24,.43),vec3(1.19,1.34,1.45),shade);
      vColor.rgb=mix(vColor.rgb,vColor.brg,.34*tint);
      vColor.rgb+=pow(max(0.,sin(center.y*2.+clock*.9)),6.)*shade*vec3(.07,.17,.32);
      vColor.rgb*=.28+.66*daylight;
      transformed.x+=.09*position.y*position.y*sin(clock*.84+center.x+.8*position.y);
      transformed.z+=.065*position.y*cos(clock+center.z+position.y);
    `,
      );
  };
  // Spatial batches let Three cull reef in distant chambers.
  groups.forEach((geometry, i) => {
    const buckets = new Map<string, T.Matrix4[]>();
    for (const mat of plants[i]) {
      const key = mat.elements
        .slice(12, 15)
        .map((v) => Math.floor(v / 32))
        .join(",");
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key)!.push(mat);
    }
    for (const mats of buckets.values()) {
      const batch = new T.InstancedMesh(geometry, material, mats.length);
      mats.forEach((m, j) => batch.setMatrixAt(j, m));
      batch.computeBoundingSphere();
      scene.add(batch);
    }
  });
}
