import * as T from "three";
import { nodes, pod, V, water, guide, SEA_LEVEL } from "./reef";
import { launchPoint } from "./surface";
import { turbineWake } from "./wake";
import { ocean } from "./art";
import { vessel } from "./models";
export type Mode = "hangar" | "dive" | "paused" | "rescued";
export function start(
  host: HTMLDivElement,
  report: (
    depth: number,
    range: number,
    turn: number,
    vertical: number,
    dock: number,
  ) => void,
  finish: () => void,
) {
  const renderer = new T.WebGLRenderer({ antialias: true });
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(68, 1, 0.08, 64);
  host.append(renderer.domElement);
  let needsRedraw = false;
  const resize = new ResizeObserver(() => {
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    // Cap the drawing buffer independently of the viewport on high-DPI displays.
    renderer.setPixelRatio(
      Math.min(devicePixelRatio, 2, Math.sqrt(2700000 / (w * h))),
    );
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    needsRedraw = true;
  });
  resize.observe(host);
  const animate = ocean(scene),
    subs = [0, 1, 2].map(vessel);
  scene.add(...subs);
  const impellers = subs.map((sub) =>
    sub.children.filter((obj) => obj.name === "rotor"),
  );
  const wake = turbineWake(scene);
  // A small world-space marker shows the actual elevation of the next opening.
  // Depth testing hides it behind stone. The HUD still gives a bearing there.
  const waypoint = new T.Mesh(
    new T.RingGeometry(0.8, 1, 4),
    new T.MeshBasicMaterial({
      color: 0xffd483,
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  );
  scene.add(waypoint);
  const keys = new Set<string>();
  const state = {
    mode: "hangar" as Mode,
    id: 0,
    inside: false,
    music: false,
    sfx: false,
    muted: false,
    keys,
    look: 0,
    pitch: 0,
    drag: false,
  };
  let audio: AudioContext | undefined,
    nextPing = 0,
    nextChord = 0;
  function enable() {
    audio ??= new AudioContext();
    void audio.resume();
  }
  function tone(freq: number, duration: number, gain: number, kind: string) {
    if (!audio) return;
    const osc = audio.createOscillator(),
      vol = audio.createGain(),
      now = audio.currentTime;
    osc.frequency.value = freq;
    vol.gain.setValueAtTime(0, now);
    vol.gain.linearRampToValueAtTime(gain, now + duration * 0.21);
    vol.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(vol).connect(audio.destination);
    osc.start();
    osc.stop(now + duration);
    sounds.set(osc, { vol, kind });
    osc.onended = () => {
      sounds.delete(osc);
    };
  }
  const sounds = new Map<OscillatorNode, { vol: GainNode; kind: string }>();
  const p = launchPoint.clone(),
    forward = new V(),
    eye = new V();
  let yaw = 0,
    turn = 0,
    speed = 0,
    lift = 0,
    trail = 0,
    time = 0,
    last = performance.now(),
    dock = 0,
    lastUi = -1;
  let launching = true;
  let cruise = true;
  function reset() {
    launching = true;
    cruise = true;
    wake.clear();
    p.copy(launchPoint);
    yaw = turn = speed = lift = trail = dock = state.look = state.pitch = 0;
    keys.clear();
  }
  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const playing = state.mode === "dive";
    for (const { vol, kind } of sounds.values())
      if (
        !playing ||
        state.muted ||
        !(kind === "music" ? state.music : state.sfx)
      ) {
        vol.gain.cancelScheduledValues(0);
        vol.gain.value = 0;
      }
    if (document.hidden) return;
    if (state.mode === "paused" || state.mode === "rescued") {
      if (needsRedraw) renderer.render(scene, camera);
      needsRedraw = false;
      return;
    }
    time += dt;
    waypoint.visible = false;
    const id = state.id,
      sub = subs[id];
    const held = (...codes: string[]) => Number(codes.some((c) => keys.has(c)));
    if (playing) {
      const smooth = 1 - Math.exp(-dt * 5);
      const throttle = held("KeyW", "ArrowUp") - held("KeyS", "ArrowDown");
      const vertical = held("KeyE", "Space") - held("KeyQ", "ShiftLeft");
      // Steering takes over the throttle without stranding the pilot at the
      // surface. The first vertical input overrides the automatic descent.
      if (keys.size) cruise = false;
      if (vertical || p.y <= nodes[0].y + 1.5) launching = false;
      const descent = launching ? Math.min(6.2, (p.y - nodes[0].y) * 1.6) : 0;
      turn +=
        ((held("KeyA", "ArrowLeft") - held("KeyD", "ArrowRight")) *
          [1.55, 2, 1.32][id] -
          turn) *
        smooth;
      speed +=
        ((cruise ? descent * 0.43 : throttle * [10, 9, 13][id]) - speed) *
        smooth;
      lift += (vertical * 8 - descent - lift) * smooth;
      yaw += turn * dt;
      trail += (yaw - trail) * (1 - Math.exp(-dt * 6));
      forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
      const step = forward.clone().multiplyScalar(speed * dt);
      step.y = lift * dt;
      const dest = p.clone().add(step);
      if (water(dest) < 2.7) {
        const normal = new V();
        for (const axis of ["x", "y", "z"] as const) {
          const q = dest.clone();
          q[axis] += 0.1;
          normal[axis] = water(q) - water(dest);
        }
        normal.normalize();
        step.addScaledVector(normal, -Math.min(0, normal.dot(step)));
      }
      if (water(dest.copy(p).add(step)) >= 2.55) p.copy(dest);
      p.y = Math.min(launchPoint.y, p.y);
      // Leave room for both hulls while the docking countdown runs.
      if (p.distanceToSquared(pod) < 4.1 ** 2)
        p.sub(pod).setLength(4.1).add(pod);
      const { target, remaining } = guide(p);
      waypoint.position.copy(target);
      waypoint.visible = target !== nodes[0] && remaining > 9;
      const delta = target.clone().sub(p);
      const angle =
        Math.hypot(delta.x, delta.z) < 1.2
          ? 0
          : Math.atan2(delta.x, -delta.z) + yaw;
      dock = p.distanceTo(pod) < 5 ? dock + dt : 0;
      if (time - lastUi > 0.09) {
        report(
          Math.round(SEA_LEVEL - p.y),
          Math.round(remaining),
          Math.atan2(Math.sin(angle), Math.cos(angle)),
          delta.y,
          dock,
        );
        lastUi = time;
      }
      if (dock >= 2) {
        state.mode = "rescued";
        finish();
      }
      if (!state.muted && state.sfx && time > nextPing) {
        tone(490 + 160 * Math.exp(-remaining / 50), 0.72, 0.028, "ping");
        nextPing = time + 3 + Math.min(3, remaining / 50);
      }
      if (!state.muted && state.music && time > nextChord) {
        const base = [110, 87.31, 130.81, 98][Math.floor(time / 6) % 4];
        for (const f of [1, 1.5, 2.25]) tone(base * f, 9, 0.022, "music");
        nextChord = time + 6;
      }
    }
    if (!state.drag) {
      state.look *= Math.exp(-dt * 4);
      state.pitch *= Math.exp(-dt * 4);
    }
    subs.forEach((s) => (s.visible = s === sub && (!playing || !state.inside)));
    sub.position.copy(p);
    sub.position.y += Math.sin(time * 1.5) * 0.12;
    sub.rotation.set(
      playing ? lift * 0.025 : 0,
      playing ? yaw : 2.5 + Math.sin(time * 0.32) * 0.25,
      turn * 0.14,
      "YXZ",
    );
    for (const rotor of impellers[id])
      rotor.rotation.z += dt * (2 + speed * 1.5);
    if (!playing) {
      camera.position
        .copy(p)
        .add(new V(0, 1.04, Math.max(5.95, 4.5 / camera.aspect)));
      camera.lookAt(
        p.x - (camera.aspect > 1.3 ? Math.min(2.85, 1.21 * camera.aspect) : 0),
        p.y -
          (camera.aspect > 1.3 ? 0.26 : Math.max(1.6, 1.86 / camera.aspect)),
        p.z,
      );
    } else {
      const heading = (state.inside ? yaw : trail) + state.look;
      const pitch = state.pitch + lift * 0.037;
      eye.set(0, 0, -1).applyEuler(new T.Euler(pitch, heading, 0, "YXZ"));
      camera.position.copy(p);
      if (state.inside) {
        camera.position.y += 0.46;
        camera.lookAt(camera.position.clone().add(eye));
      } else {
        const offset = eye.clone().multiplyScalar(-7);
        offset.y += 3.05;
        for (let i = 1; i <= 20; i++) {
          const q = p.clone().addScaledVector(offset, i / 20);
          if (water(q) < 1.6) break;
          camera.position.copy(q);
        }
        if (camera.position.distanceTo(p) < 3) sub.visible = false;
        camera.lookAt(
          eye
            .multiplyScalar(5)
            .add(p)
            .add(new V(0, 1.72, 0)),
        );
      }
    }
    if (waypoint.visible) {
      waypoint.quaternion.copy(camera.quaternion);
      waypoint.scale.setScalar(
        waypoint.position.distanceTo(camera.position) * 0.017,
      );
      waypoint.material.opacity = 0.71 + 0.16 * Math.sin(time * 2);
    }
    wake.update(dt, speed, sub, impellers[id], renderer.domElement.height);
    animate(time, p, forward, camera.position);
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(frame);
  return {
    state,
    reset,
    enable,
    dispose() {
      resize.disconnect();
      renderer.setAnimationLoop(null);
      void audio?.close();
      scene.environment?.dispose();
      scene.traverse((obj) => {
        if (obj instanceof T.InstancedMesh) obj.dispose();
        if (
          obj instanceof T.Mesh ||
          obj instanceof T.Points ||
          obj instanceof T.Sprite
        ) {
          obj.geometry.dispose();
          obj.material.map?.dispose();
          obj.material.dispose();
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
