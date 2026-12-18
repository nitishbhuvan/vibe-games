import * as T from "three";
import { cavern, nodes, pod, V } from "./reef";
import { randomStream, reefLife } from "./flora";
import { fauna } from "./wildlife";
import { rescuePod } from "./models";
import { rockSurface } from "./waterlight";

// The canopy and painted metal reflect narrow skylights and cyan reef light.
function reflections() {
  const w = 256,
    h = 128,
    data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const a = (x / w) * Math.PI * 2,
        v = y / h;
      const sunlight = Math.exp(
        -((v - 0.76 - 0.12 * Math.sin(a * 3)) ** 2) * 440,
      );
      const strip = Math.sin(a * 11) > 0.72 && v > 0.41 && v < 0.64;
      const intensity =
        0.055 + 0.34 * v ** 2 + 0.7 * sunlight + (strip ? 0.55 : 0);
      data.set(
        [116, 211, 255, 255].map((c, i) =>
          i === 3 ? 255 : Math.min(255, c * intensity),
        ),
        4 * (y * w + x),
      );
    }
  const env = new T.DataTexture(data, w, h);
  env.mapping = T.EquirectangularReflectionMapping;
  env.needsUpdate = true;
  return env;
}

function plankton(scene: T.Scene, clock: { value: number }) {
  const random = randomStream(814);
  const stars = new T.BufferGeometry();
  const points = Array.from({ length: 8400 }, () => random() * 48 - 24);
  stars.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  const dust = new T.Points(
    stars,
    new T.ShaderMaterial({
      uniforms: { clock },
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader: `
      uniform float clock;
      varying float spark;
      void main(){
        vec3 p=position;
        p.y+=clock*.13;
        p.x+=.27*sin(clock*.6+position.y);
        p=mod(p-cameraPosition+24.,48.)-24.;
        vec4 view=modelViewMatrix*vec4(p+cameraPosition,1.);
        spark=(.48+.3*sin(clock+position.x))*(1.-smoothstep(11.,24.,length(p)))*smoothstep(.1,1.3,length(p));
        gl_PointSize=clamp((32.+20.*sin(position.z)) / max(.1,-view.z),1.,8.);
        gl_Position=projectionMatrix*view;
      }`,
      fragmentShader: `
      varying float spark;
      void main(){
        float a=1.-smoothstep(.0,.5,distance(gl_PointCoord,vec2(.5)));
        gl_FragColor=vec4(.48,.93,1.,a*spark);
      }`,
    }),
  );
  dust.frustumCulled = false;
  scene.add(dust);
}

// Cross-sections of scattered light through fractures in each chamber roof.
function skylights(scene: T.Scene, clock: { value: number }) {
  const material = new T.ShaderMaterial({
    uniforms: { clock },
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      varying float dist;
      void main(){
        vUv=uv;
        vec4 view=modelViewMatrix*instanceMatrix*vec4(position,1.);
        dist=-view.z;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader: `
      varying vec2 vUv;
      varying float dist;
      uniform float clock;
      void main(){
        float x=vUv.x;
        float a=.48+.18*sin(x*31.+clock*.33)+.15*sin(57.*x-clock*.23)+.085*cos(x*92.+clock*.4);
        a*=pow(max(0.,sin(x*3.14159)),2.)*pow(vUv.y,1.6)*smoothstep(1.,8.,dist)*(1.-smoothstep(22.,52.,dist));
        gl_FragColor=vec4(.32,.87,1.,a*.47);
      }`,
  });
  material.forceSinglePass = true;
  const columns = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    material,
    nodes.length * 5,
  );
  const temp = new T.Object3D();
  nodes.forEach((p, i) => {
    for (let j = 0; j < 5; j++) {
      temp.rotation.set(-0.14, j * 0.6, -0.38, "ZXY");
      temp.position.copy(p).add(new V(Math.sin(j * 9) * 7, 2, -4 - j * 2.3));
      temp.scale.set(j === 1 ? 15 : 7, 39, 1);
      temp.updateMatrix();
      columns.setMatrixAt(i * 5 + j, temp.matrix);
    }
  });
  scene.add(columns);
}

export function ocean(scene: T.Scene) {
  scene.fog = new T.FogExp2(0x07385c, 0.037);
  scene.background = new T.Color(0x063458);
  scene.environment = reflections();
  const rock = rockSurface(),
    wall = cavern(rock);
  const clock = rock.uniforms.clock;
  const sun = new T.DirectionalLight(0xfff3da, 2.9);
  sun.position.set(3, 8, 4);
  const rim = new T.DirectionalLight(0x37dfff, 3.2);
  rim.position.set(-4, 2, -6);
  scene.add(wall, sun, rim, new T.HemisphereLight(0xd3fcff, 0x476ecf, 1.24));
  reefLife(scene, wall, clock);
  const swim = fauna(scene, clock);
  plankton(scene, clock);
  skylights(scene, clock);
  const capsule = rescuePod();
  scene.add(capsule);
  capsule.position.copy(pod);
  return (t: number, p: T.Vector3, forward: T.Vector3) => {
    clock.value = t;
    rock.uniforms.lamp.value.copy(p);
    rock.uniforms.bearing.value.copy(forward);
    swim(t, p);
    capsule.position.y = pod.y + 0.24 * Math.sin(t * 0.7);
  };
}
