import * as T from 'three';
import { speedBlur } from './speedBlur.ts';
import { makeCar } from './car.ts';
import { makeCity, position } from './city.ts';
import { bloom } from './paint.ts';
import { makeReflections } from './reflections.ts';
import { frameBudget, mobilePresets, presets, renderRatio, type Quality } from './graphics.ts';
import type { Race } from './race.ts';
import { clamp, wrap, type Light } from './tracks.ts';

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

export function raceView(canvas: HTMLCanvasElement, race: Race, light: Light, quality: Quality) {
  const preset = presets[quality];
  const mobile = matchMedia('(pointer: coarse) and (hover: none)').matches ? mobilePresets[quality] : null;
  const budget = frameBudget(quality, !!mobile);
  const performanceMode = quality === 'Performance';
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: !!mobile || quality === 'High',
    alpha: false,
    powerPreference: 'high-performance',
  });
  const scene = new T.Scene();
  // Only scenery casts into the static sun map. Cars have local contact shadows.
  renderer.shadowMap.enabled = preset.shadowSize > 0 && light !== 'Night';
  renderer.shadowMap.type = quality === 'High' ? T.PCFShadowMap : T.BasicShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const camera = new T.PerspectiveCamera(57, 1, 0.18, 1400);
  camera.layers.enable(1);
  const glow = bloom();
  const reflections = makeReflections(light, quality);
  const { sky, shadow } = makeCity(scene, race.track, light, glow, reflections, quality, !!mobile);
  const models = race.cars.map((car, i) => {
    const model = makeCar(car.paint, reflections, glow, i, light, performanceMode, mobile?.detailRange);
    scene.add(model.group);
    return model;
  });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const blur = quality === 'High' && !reduce ? speedBlur() : null;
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
  smoke.layers.set(1);
  scene.add(smoke);
  const headlights = new T.SpotLight(
    0xfff4dd,
    light === 'Night' ? 55 : light === 'Sunset' ? 31 : 0,
    65,
    0.64,
    0.78,
    1.65,
  );
  if (headlights.intensity) scene.add(headlights, headlights.target);
  const resize = () => {
    const w = Math.max(canvas.clientWidth, 1),
      h = Math.max(canvas.clientHeight, 1);
    renderer.setPixelRatio(renderRatio(w, h, devicePixelRatio, budget.resolution, mobile?.pixels));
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
  function draw(elapsed: number, braking: boolean) {
    const dt = Math.min(elapsed, 0.12);
    if (budget.sample(elapsed)) resize();
    race.cars.forEach((car, i) => {
      const model = models[i];
      const p = track.at(car.distance);
      const gap = wrap(car.distance - player.distance + 25, track.length) - 25;
      model.group.visible = !i || (!car.finished && gap > -7 && gap < preset.rivalRange);
      if (!model.group.visible) return;
      model.updateDetail?.(gap);
      model.group.position.copy(position(p, car.lane, 0.015));
      const heading = Math.atan2(-p.rz, p.rx);
      const grade = p.grade / clamp(1 - p.turn * car.lane, 0.65, 1.35);
      model.group.rotation.set(Math.atan(grade), heading, 0, 'YXZ');
      model.group.rotateY(-car.yaw).rotateZ(-car.yaw * 0.08);
      const yaw = heading - car.yaw;
      const sin = Math.sin(yaw),
        cos = Math.cos(yaw);
      model.shadowOffset.set(shadow.x * cos - shadow.z * sin, shadow.x * sin + shadow.z * cos);
      model.shadow.rotation.z = car.yaw * 0.08;
      model.flames.visible = !i && race.boosting;
      if (model.flames.visible && !reduce)
        model.flames.scale.z = 1 + 0.12 * Math.sin(race.time * 27) + 0.08 * Math.sin(race.time * 41);
      const brake = i === 0 && braking;
      model.tail.opacity = brake ? 1.55 : light === 'Day' ? 0.1 : 0.68;
      if (model.pool) model.pool.opacity = brake ? 0.78 : light === 'Day' ? 0.04 : 0.48;
    });
    const p = track.at(player.distance);
    headlights.position.copy(position(track.at(player.distance + 1.92), player.lane, 0.71));
    headlights.target.position.copy(position(track.at(player.distance + 11), player.lane, 0));
    smoke.visible = !reduce && !performanceMode && (race.drifting || race.impact > 0);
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
    const back = 6.48 + portrait * 4.3 + intro * 2.6;
    const offset = clamp(chase * 0.43 + player.lane * 0.57, -7.72, 7.72);
    // The inside lane has a smaller radius. Compensate for the shorter arc
    // so the camera can't run into the wing on the tightest hairpins.
    const arcScale = clamp(1 - p.turn * offset, 0.65, 1.35);
    const behind = track.at(player.distance - back / arcScale);
    camera.position.copy(position(behind, offset + intro * 2.4, 2.17 + portrait * 2 + intro * 1.75));
    const target = position(track.at(player.distance + 9), player.lane * 0.94, 0.77);
    const centre = position(p, player.lane);
    // Limit horizontal look-ahead on narrow screens while keeping the grade.
    const focus = camera.position.clone().lerp(target, back / (back + 9));
    focus.lerp(centre.clone().setY(focus.y), (0.26 + 0.68 * portrait) * (1 - intro));
    if (!reduce && race.impact) camera.position.y += Math.sin(race.time * 96) * race.impact * 0.24;
    camera.lookAt(focus);
    if (!reduce) camera.rotateZ(clamp(p.turn * player.speed * 0.041, -0.044, 0.044));
    camera.fov = 48 + portrait * 18 + (reduce ? 0 : player.speed * 0.052 + boost * 6);
    camera.updateProjectionMatrix();
    sky.position.copy(camera.position);
    reflections.capture(renderer, scene, camera, centre, p.grade / arcScale, budget.resolution);
    if (blur && budget.resolution === 1 && camera.aspect > 1.2 && player.speed > 12)
      blur.draw(renderer, scene, camera, player.speed, boost);
    else renderer.render(scene, camera);
  }
  return {
    draw,
    get fps() {
      return budget.fps;
    },
    dispose() {
      observer.disconnect();
      disposeScene(scene);
      reflections.dispose();
      blur?.dispose();
      renderer.dispose();
      if (!canvas.isConnected) renderer.forceContextLoss();
    },
  };
}
