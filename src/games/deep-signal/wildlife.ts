import * as T from "three";
import { Garden, randomStream } from "./flora";
import { nodes, V } from "./reef";
import { glow } from "./models";

const tau = 2 * Math.PI;
function jellyShape() {
  const bell = new Garden(),
    threads = new Garden();
  const rand = randomStream(22);
  bell.surface(22, 72, (u, v) => {
    const a = v * tau;
    const r =
      Math.sin(u * 1.87) *
      (0.94 + 0.037 * Math.cos(12 * a) + 0.048 * Math.sin(24 * a) * u ** 6);
    const y = Math.cos(u * 1.87) * 0.83 + Math.sin(12 * a) * u ** 5 * 0.069;
    const p = new V(Math.cos(a) * r, y, Math.sin(a) * r);
    const color = new T.Color("#5d45ff").lerp(
      new T.Color("#60faff"),
      0.5 + 0.45 * Math.cos(u * 7),
    );
    color.lerp(
      new T.Color("#ffeaff"),
      Math.max(0, Math.cos(12 * a)) ** 9 * 0.8 + u ** 22 * 0.2,
    );
    if (u > 0.95) color.set("#ffadee");
    return [p, color];
  });
  for (let i = 0; i < 22; i++) {
    const a = (tau * i) / 22,
      inner = i % 3 === 0,
      len = (inner ? 2.7 : 1.35) + rand() * 1.82;
    threads.surface(22, 3, (u, v) => {
      const k = a + u * 0.94 + Math.sin(u * 9 + i) * 0.2;
      const width = (inner ? 0.17 : 0.026) * (1 - 0.8 * u);
      const r =
        (inner ? 0.28 : 0.79) * (1 - 0.48 * u) + 0.07 * Math.sin(u * 12 + a);
      const wobble = inner ? 0.063 * Math.sin(u * 41 + v * 7) : 0;
      const p = new V(
        Math.cos(k) * r + (v - 0.5) * width,
        -0.13 - len * u + wobble,
        Math.sin(k) * r + (v - 0.5) * width * Math.cos(k * 4),
      );
      return [
        p,
        new T.Color(inner ? "#ff77f3" : "#55f6ff")
          .lerp(new T.Color("#292980"), u * 0.94)
          .multiplyScalar(inner ? 0.85 : 1),
      ];
    });
  }
  return [bell.mesh(), threads.mesh()];
}
function jellyfish(
  geometry: T.BufferGeometry[],
  clock: { value: number },
  i: number,
) {
  const jelly = new T.Group();
  const colors = ["#fffaff", "#ff9bff", "#85fcff"];
  geometry.forEach((shape, k) => {
    const mat = new T.MeshBasicMaterial({
      side: T.DoubleSide,
      vertexColors: true,
      transparent: true,
      color: colors[i % 3],
      blending: T.AdditiveBlending,
      depthWrite: false,
      opacity: k === 0 ? 0.31 : 0.58,
    });
    mat.forceSinglePass = true;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.clock = clock;
      shader.vertexShader =
        "uniform float clock;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `
        vec3 transformed=position;
        float t=clock*2.+modelMatrix[3].x;
        float lengthDown=max(0.,-position.y);
        transformed.xz*=1.+.106*sin(t+position.y*1.8);
        transformed.x+=lengthDown*(.13*sin(1.6*position.y+t)+.18);
        transformed.z+=lengthDown*.074*sin(2.*position.y+t);
        transformed.y*=1.-.1*cos(t);
      `,
        );
    };
    jelly.add(new T.Mesh(shape, mat));
  });
  glow(jelly, i % 3 === 1 ? "#e33aff" : "#00faff", 0, 0.08, 0, 4.45, 0.48);
  glow(jelly, "#b998ff", 0, 0.02, 0, 1.5, 0.56);
  return jelly;
}

function rayShape() {
  const ray = new Garden();
  ray.surface(60, 32, (u, v) => {
    const r =
      (0.07 + 0.89 * Math.sin(Math.min(1, u * 2.6) * Math.PI * 0.5) ** 0.75) *
      (1 - u) ** 1.32;
    const a = v * tau;
    const p = new V(Math.sin(a) * r, Math.cos(a) * r * 0.88, (u - 0.36) * 11);
    const c = new T.Color("#071634").lerp(
      new T.Color("#12899a"),
      Math.max(0, -Math.cos(a)),
    );
    const line = Math.abs(Math.sin(a)) - 0.71 - 0.13 * Math.sin(u * 24);
    c.lerp(new T.Color("#25faff"), Math.exp(-line * line * 160) * 0.82);
    if (Math.cos(a) > 0.8 && Math.sin(u * 98) > 0.15)
      c.lerp(new T.Color("#759aff"), 0.66);
    return [p, c];
  });
  for (const k of [-1, 1]) {
    // Broad tapered wings, swept horns and a pair of caudal fins.
    for (const tail of [false, true]) {
      ray.surface(26, 24, (u, v) => {
        const width = (tail ? 1.4 : 3.15) * (1 - u) ** 0.72;
        const p = new V(
          k * (tail ? 1.59 : 4.12) * u,
          0.33 * Math.sin(u * 4) + 0.27 * Math.sin(v * Math.PI) * (1 - u),
          (tail ? 5.1 : -2.4) +
            u * (tail ? 1.62 : 2.42) +
            v * width +
            0.17 * Math.sin(23 * u) * v ** 3,
        );
        const c = new T.Color("#124a76").lerp(new T.Color("#523cc4"), u);
        c.lerp(
          new T.Color("#4dffea"),
          Math.min(1, v ** 8 + Math.max(0, Math.sin(u * 43)) ** 12 * 0.65),
        );
        return [p, c];
      });
    }
    ray.surface(9, 6, (u, v) => [
      new V(
        k * (0.3 + 0.63 * u) + Math.cos(v * tau) * 0.13 * (1 - u),
        0.08 + u * 0.74 + Math.sin(v * tau) * 0.13 * (1 - u),
        -3.2 + 1.45 * u,
      ),
      new T.Color("#64efdf"),
    ]);
    ray.surface(8, 10, (u, v) => [
      new V(
        k * 0.38 + 0.107 * Math.sin(u * Math.PI) * Math.cos(v * tau),
        0.092 + 0.09 * Math.cos(u * Math.PI),
        -3.15 + 0.19 * Math.sin(u * Math.PI) * Math.sin(v * tau),
      ),
      new T.Color("#ffe384"),
    ]);
  }
  for (let j = 0; j < 15; j++) {
    const u = j / 15;
    ray.surface(4, 3, (a, b) => [
      new V(
        0.024 * Math.cos(b * tau),
        (0.44 + a * 0.6) * (1 - u),
        -2 + j * 0.49 + a * 0.71 + 0.33 * b * (1 - a),
      ),
      new T.Color("#323fad").lerp(new T.Color("#ff6fda"), a),
    ]);
  }
  return ray.mesh();
}
function shoalShape() {
  const school = new Garden(),
    rand = randomStream(50);
  const motion: number[] = [];
  for (let i = 0; i < 22; i++) {
    const origin = new V(rand() * 6 - 3, rand() * 2.6 - 1.3, rand() * 5 - 2.5);
    const size = 0.68 + rand() * 0.58,
      phase = rand() * tau;
    const stripe = new T.Color(i % 4 === 0 ? "#ffae67" : "#49eed5");
    const at = (x: number, y: number, z: number) => {
      motion.push(z, phase);
      return new V(x, y, z).multiplyScalar(size).add(origin);
    };
    school.surface(12, 10, (u, v) => {
      const a = v * tau;
      const r = 0.193 * Math.sin(u * Math.PI) ** 0.68 * (1.38 - u);
      const color = new T.Color("#09244a").lerp(
        new T.Color("#39889b"),
        0.5 - 0.5 * Math.cos(a),
      );
      color.lerp(stripe, Math.sin(a) ** 12 * 0.9);
      return [
        at(Math.sin(a) * r * 0.58, Math.cos(a) * r, u * 0.87 - 0.45),
        color,
      ];
    });
    for (const side of [-1, 1]) {
      school.surface(3, 3, (u, v) => [
        at(0, side * u * (0.034 + 0.17 * v), 0.33 + u * (0.16 + 0.14 * v)),
        stripe.clone().multiplyScalar(0.28 + 0.53 * u),
      ]);
      school.surface(2, 2, (u, v) => [
        at(
          side * (0.067 + 0.16 * u),
          -0.02 - 0.09 * u,
          -0.14 + 0.23 * u + 0.13 * v * (1 - u),
        ),
        stripe.clone().multiplyScalar(0.45),
      ]);
      school.surface(4, 6, (u, v) => [
        at(
          side * 0.088,
          0.035 + 0.03 * Math.sin(u * Math.PI) * Math.sin(v * tau),
          -0.278 + 0.03 * Math.sin(u * Math.PI) * Math.cos(v * tau),
        ),
        new T.Color("#ffdc80"),
      ]);
    }
  }
  const shape = school.mesh();
  shape.setAttribute("motion", new T.Float32BufferAttribute(motion, 2));
  return shape;
}
export function fauna(scene: T.Scene, clock: { value: number }) {
  const jelly = jellyShape(),
    beast = rayShape(),
    school = shoalShape();
  function swimming(wings: boolean) {
    const mat = new T.MeshBasicMaterial({
      side: T.DoubleSide,
      vertexColors: true,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.clock = clock;
      shader.vertexShader =
        (wings ? "" : "attribute vec2 motion;\n") +
        "uniform float clock;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          wings
            ? `
        vec3 transformed=position;
        transformed.x+=.029*pow(max(0.,position.z+1.),2.)*sin(clock*1.8-position.z*.8);
        transformed.y+=.36*abs(position.x)*sin(clock*1.65-abs(position.x)*.55);
      `
            : `
        vec3 transformed=position;
        float phase=motion.y;
        transformed.x+=.18*smoothstep(-.15,.63,motion.x)*sin(clock*8.-motion.x*4.+phase);
        transformed.x+=.37*sin(clock*.84+phase);
        transformed.y+=.26*sin(clock*1.21+phase);
        transformed.z+=.44*cos(clock*.93+phase);
      `,
        );
    };
    mat.customProgramCacheKey = () => (wings ? "dragon" : "fish");
    return mat;
  }
  const scales = swimming(true),
    fish = swimming(false);
  const habitats = nodes.map((n, i) => {
    const group = new T.Group();
    group.position.copy(n);
    const dragon = new T.Mesh(beast, scales),
      shoal = new T.Mesh(school, fish);
    const swarm = Array.from({ length: 6 }, (_, j) =>
      jellyfish(jelly, clock, i + j),
    );
    group.add(dragon, shoal, ...swarm);
    scene.add(group);
    return { group, dragon, shoal, swarm };
  });
  const relative = new V();
  return (t: number, position: T.Vector3, eye: T.Vector3) => {
    habitats.forEach(({ group, dragon, shoal, swarm }, i) => {
      group.visible = group.position.distanceToSquared(position) < 54 ** 2;
      if (!group.visible) return;
      // Slide swimmers away from both the sub and the trailing camera.
      function avoid(obj: T.Object3D, distance: number, direction: number) {
        const separation = Math.min(
          relative.copy(group.position).add(obj.position).distanceTo(position),
          relative.distanceTo(eye),
        );
        obj.position.y +=
          direction * (distance - Math.min(distance, separation)) * 0.95;
      }
      const angle = t * 0.19 + i;
      dragon.position.set(
        11.8 * Math.sin(angle),
        5.4 + Math.sin(t * 0.64 + i),
        -11.8 * Math.cos(angle),
      );
      dragon.rotation.set(
        0.085 * Math.cos(t * 0.64 + i),
        -angle - Math.PI / 2,
        0.15 * Math.sin(t * 0.4),
        "YXZ",
      );
      avoid(dragon, 8, 1);
      const a = i + 1.7 + t * 0.31;
      shoal.position.set(
        Math.sin(a) * 10,
        -2.7 + Math.cos(a) * 2,
        -Math.cos(a) * 10,
      );
      shoal.rotation.y = -a - Math.PI / 2;
      avoid(shoal, 7, -1);
      swarm.forEach((jelly, j) => {
        const b = j * 2.4 + i + 0.043 * t + 0.63;
        const scale = [1.24, 0.62, 0.8, 1.06, 0.54, 0.9][j];
        jelly.scale.setScalar(scale);
        jelly.position.set(
          Math.sin(b) * (9 + j),
          Math.sin(j * 7.3 + i) * 3.5 + 0.83 * Math.sin(t * 0.83 + j) + 0.65,
          -Math.cos(b) * (9 + j),
        );
        avoid(jelly, 5, 1);
        jelly.rotation.z = 0.13 * Math.sin(t * 0.65 + j);
      });
    });
  };
}
