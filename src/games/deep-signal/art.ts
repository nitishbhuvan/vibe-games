import * as T from "three";
import { cavern, nodes, pod, V, SEA_LEVEL } from "./reef";
import { seaSurface } from "./surface";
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
      uniforms: { clock, sea: { value: SEA_LEVEL } },
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader: `
      uniform float clock, sea;
      varying float spark;
      void main(){
        vec3 p=position;
        p.y+=clock*.13;
        p.x+=.27*sin(clock*.6+position.y);
        p=mod(p-cameraPosition+24.,48.)-24.;
        vec4 view=modelViewMatrix*vec4(p+cameraPosition,1.);
        spark=(.48+.3*sin(clock+position.x))*(1.-smoothstep(11.,24.,length(p)))*smoothstep(.1,1.3,length(p));
        spark*=smoothstep(0.,2.,sea-cameraPosition.y-p.y);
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
function skylights(
  scene: T.Scene,
  clock: { value: number },
  daylight: { value: number },
) {
  const material = new T.ShaderMaterial({
    uniforms: { clock, daylight },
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
      uniform float clock,daylight;
      void main(){
        float x=vUv.x;
        float a=.48+.18*sin(x*31.+clock*.33)+.15*sin(57.*x-clock*.23)+.085*cos(x*92.+clock*.4);
        a*=pow(max(0.,sin(x*3.14159)),2.)*pow(vUv.y,1.6)*smoothstep(1.,8.,dist)*(1.-smoothstep(22.,52.,dist));
        a*=1.-smoothstep(.75,1.,vUv.y);
        gl_FragColor=vec4(.24,.79,1.,a*(.04+.41*daylight));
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
  const fog = new T.FogExp2(0x07385c, 0.037);
  scene.fog = fog;
  const deep = new T.Color(0x020b21),
    shallow = new T.Color(0x084668);
  scene.environment = reflections();
  const rock = rockSurface(),
    wall = cavern(rock);
  const clock = rock.uniforms.clock;
  const sun = new T.DirectionalLight(0xfff3da, 2.9);
  sun.position.set(3, 8, 4);
  const rim = new T.DirectionalLight(0x37dfff, 3.2);
  rim.position.set(-4, 2, -6);
  const skylight = new T.HemisphereLight(0xd3fcff, 0x476ecf, 1.24);
  scene.add(wall, sun, rim, skylight);
  const surface = seaSurface(scene, clock);
  const daylight = rock.uniforms.daylight;
  reefLife(scene, wall, clock, daylight);
  const swim = fauna(scene, clock);
  plankton(scene, clock);
  skylights(scene, clock, daylight);
  const capsule = rescuePod();
  scene.add(capsule);
  capsule.position.copy(pod);
  return (t: number, p: T.Vector3, forward: T.Vector3, eye: T.Vector3) => {
    clock.value = t;
    // One continuous attenuation curve, independent of chamber boundaries.
    const light = Math.exp(-Math.max(0, SEA_LEVEL - p.y) / 62);
    daylight.value = light;
    sun.intensity = 0.23 + 2.55 * light;
    skylight.intensity = 0.24 + light;
    rim.intensity = 1.12 + 1.48 * light;
    scene.environmentIntensity = 0.25 + 0.69 * light;
    fog.color.copy(deep).lerp(shallow, light);
    fog.density = 0.044 - 0.012 * light;
    surface(eye, light);
    if (scene.background instanceof T.Color)
      rock.uniforms.haze.value.copy(scene.background);
    rock.uniforms.lamp.value.copy(p);
    rock.uniforms.bearing.value.copy(forward);
    swim(t, p, eye);
    capsule.position.y = pod.y + 0.24 * Math.sin(t * 0.7);
  };
}
