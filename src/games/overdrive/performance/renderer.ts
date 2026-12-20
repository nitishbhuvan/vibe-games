import * as T from 'three';
import { makeCar } from './car.ts';
import { makeCity, position } from './city.ts';
import { bloom, reflections } from '../paint.ts';
import type { Race } from '../race.ts';
import { clamp, wrap, type Light } from '../tracks.ts';

function disposeScene(scene: T.Scene) {
  const materials = new Set<T.Material>();
  const textures = new Set<T.Texture>();
  scene.traverse((obj) => {
    if (obj instanceof T.DirectionalLight) obj.dispose();
    if (obj instanceof T.InstancedMesh) obj.dispose();
    if (obj instanceof T.Mesh || obj instanceof T.Sprite || obj instanceof T.Points) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) obj.material.forEach((mat) => materials.add(mat));
      else materials.add(obj.material);
    }
  });
  materials.forEach((mat) => {
    Object.values(mat).forEach((value) => {
      if (value instanceof T.Texture) textures.add(value);
    });
    mat.dispose();
  });
  textures.forEach((tex) => tex.dispose());
}

export function raceView(canvas: HTMLCanvasElement, race: Race, light: Light) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  const scene = new T.Scene();
  // Only scenery casts into the static sun map. Cars have local contact shadows.
  renderer.shadowMap.enabled = light !== 'Night';
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const camera = new T.PerspectiveCamera(57, 1, 0.18, 1400);
  const glow = bloom(),
    env = reflections(light);
  const sky = makeCity(scene, race.track, light, glow);
  const models = race.cars.map((car, i) => {
    const model = makeCar(car.paint, env, glow, i === 0);
    scene.add(model.group);
    return model;
  });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mist = new T.BufferGeometry();
  const sparks = new Float32Array(36 * 3);
  const smoke = new T.Points(
    mist,
    new T.PointsMaterial({
      color: 0xcfd9e6,
      map: glow,
      opacity: 0.5,
      size: 1.8,
      transparent: true,
      depthWrite: false,
    }),
  );
  mist.setAttribute('position', new T.BufferAttribute(sparks, 3));
  smoke.frustumCulled = false;
  scene.add(smoke);
  const headlights = new T.SpotLight(
    0xfff4dd,
    light === 'Night' ? 430 : light === 'Sunset' ? 185 : 0,
    65,
    0.64,
    0.78,
    1.65,
  );
  if (headlights.intensity) scene.add(headlights, headlights.target);
  let quality = 1,
    sample = 0,
    seconds = 0;
  const resize = () => {
    const w = Math.max(canvas.clientWidth, 1),
      h = Math.max(canvas.clientHeight, 1);
    renderer.setPixelRatio(quality * Math.min(devicePixelRatio, 1.65, Math.sqrt(1900000 / (w * h))));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  const { track, player } = race;
  let chase = player.lane,
    boost = 0;
  function draw(dt: number, braking: boolean) {
    if (dt > 0 && quality > 0.6) {
      seconds += dt;
      if (++sample === 40) {
        if (seconds > 1.55) {
          quality *= 0.76;
          resize();
        }
        seconds = sample = 0;
      }
    }
    race.cars.forEach((car, i) => {
      const model = models[i];
      const p = track.at(car.distance);
      const gap = wrap(car.distance - player.distance + 25, track.length) - 25;
      model.group.visible = !i || (!car.finished && gap > -7 && gap < 340);
      model.group.position.copy(position(p, car.lane, 0.045));
      model.group.rotation.set(
        Math.atan(p.grade),
        Math.atan2(-p.rz, p.rx) - car.yaw,
        -car.yaw * 0.08,
        'YXZ',
      );
      model.flames.visible = !i && race.boosting;
      model.tail.opacity = i === 0 && braking ? 2 : light === 'Day' ? 0.38 : 0.95;
    });
    const p = track.at(player.distance);
    headlights.position.copy(position(p, player.lane, 1.24));
    headlights.target.position.copy(position(track.at(player.distance + 15), player.lane, 0));
    smoke.visible = !reduce && (race.drifting || race.impact > 0);
    if (smoke.visible) {
      for (let i = 0; i < 36; i++) {
        const t = wrap(i / 36 + race.time * 3, 1);
        const loc = position(
          track.at(player.distance - 1.6 - t * 4),
          player.lane + (i % 2 ? 1 : -1) + Math.cos(i * 2) * t - player.lateral * t * 0.22,
          0.2 + Math.sin(i) ** 2 * t,
        );
        loc.toArray(sparks, i * 3);
      }
      mist.attributes.position.needsUpdate = true;
    }
    chase += (player.lane - chase) * (1 - Math.exp(-dt * 9));
    boost += (Number(race.boosting) - boost) * (1 - Math.exp(-dt * 6));
    const portrait = clamp(1.2 - camera.aspect, 0, 0.8);
    const intro = reduce ? 0 : clamp(-race.time / 3, 0, 1) ** 2;
    const back = 7.35 + portrait * 3.8 + intro * 2.2;
    const offset = clamp(chase * 0.58 + player.lane * 0.42, -7.72, 7.72);
    const behind = track.at(player.distance - back);
    camera.position.copy(position(behind, offset + intro * 2, 3.1 + portrait * 1.4 + intro * 1.55));
    const target = position(track.at(player.distance + 9), player.lane * 0.78, 0.94);
    if (!reduce && race.impact) camera.position.y += Math.sin(race.time * 96) * race.impact * 0.24;
    camera.lookAt(target);
    if (!reduce) camera.rotateZ(clamp(p.turn * player.speed * 0.041, -0.044, 0.044));
    camera.fov = 55 + portrait * 12 + (reduce ? 0 : player.speed * 0.065 + boost * 7);
    camera.updateProjectionMatrix();
    sky.position.copy(camera.position);
    renderer.render(scene, camera);
  }
  return {
    draw,
    dispose() {
      observer.disconnect();
      disposeScene(scene);
      renderer.dispose();
    },
  };
}
