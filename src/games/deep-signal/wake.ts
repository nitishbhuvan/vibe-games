import * as T from "three";
import { SEA_LEVEL, V } from "./reef";

// Emit into world space so trails stay behind when the pilot turns.
// Each bubble occupies one slot in a single dynamic point buffer.
export function turbineWake(scene: T.Scene) {
  const capacity = 320;
  const geometry = new T.BufferGeometry();
  const positions = new T.BufferAttribute(
    new Float32Array(capacity * 3),
    3,
  ).setUsage(T.DynamicDrawUsage);
  const bubbles = new T.BufferAttribute(
    new Float32Array(capacity * 2),
    2,
  ).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute("position", positions);
  geometry.setAttribute("bubble", bubbles);
  const particles = new T.Points(
    geometry,
    new T.ShaderMaterial({
      uniforms: { heightPx: { value: 1 } },
      transparent: true,
      depthWrite: false,
      vertexShader: `
     attribute vec2 bubble;
     uniform float heightPx;
     varying float opacity;
     void main(){
       vec4 view=modelViewMatrix*vec4(position,1.);
       gl_Position=projectionMatrix*view;
       opacity=bubble.y*smoothstep(.55,1.7,-view.z);
       gl_PointSize=clamp(bubble.x*heightPx*projectionMatrix[1][1]/max(.1,-view.z),1.,26.);
     }`,
      fragmentShader: `
     varying float opacity;
     void main(){
       vec2 p=gl_PointCoord*2.-1.;
       float r=length(p);
       float edge=smoothstep(.46,.87,r)*(1.-smoothstep(.86,1.,r));
       float glint=1.-smoothstep(.06,.36,length(p+vec2(.28,.49)));
       float alpha=.13*(1.-smoothstep(.6,.98,r))+.74*edge+glint;
       gl_FragColor=vec4(mix(vec3(.34,.83,.94),vec3(.96,1.,1.),glint+edge*.42),opacity*alpha);
     }`,
    }),
  );
  particles.frustumCulled = false;
  scene.add(particles);
  const pool = Array.from({ length: capacity }, () => ({
    pos: new V(),
    velocity: new V(),
    age: 0,
    life: 0,
    size: 0,
  }));
  let index = 0,
    credit = 0;
  function clear() {
    for (const b of pool) b.life = 0;
    credit = 0;
    geometry.setDrawRange(0, 0);
  }
  function update(
    dt: number,
    speed: number,
    sub: T.Group,
    rotors: T.Object3D[],
    height: number,
  ) {
    const thrust = Math.abs(speed);
    const sign = Math.sign(speed);
    if (thrust > 0.2) {
      credit += dt * Math.min(105, 10 + thrust * 8);
      while (credit >= 1) {
        credit--;
        for (const rotor of rotors) {
          const b = pool[index++ % capacity];
          const a = Math.random() * Math.PI * 2,
            r = 0.08 + 0.23 * Math.random();
          b.pos
            .set(
              rotor.position.x + r * Math.cos(a),
              r * Math.sin(a),
              sign > 0 ? rotor.position.z + 0.11 : -1.06,
            )
            .applyQuaternion(sub.quaternion)
            .add(sub.position);
          b.velocity
            .set(
              0.62 * Math.cos(a),
              0.62 * Math.sin(a),
              sign * (1.8 + Math.random() * 2.4),
            )
            .applyQuaternion(sub.quaternion);
          b.age = 0;
          b.life = 0.67 + Math.random() * 0.73;
          b.size = 0.015 + 0.049 * Math.random() ** 2;
        }
      }
    }
    let count = 0;
    for (const b of pool) {
      if (b.age >= b.life) continue;
      b.age += dt;
      b.pos.addScaledVector(b.velocity, dt);
      b.velocity.multiplyScalar(Math.exp(-dt * 2.4));
      b.velocity.y += dt * 3.7;
      if (b.pos.y > SEA_LEVEL + 0.08) {
        b.life = 0;
        continue;
      }
      const t = Math.min(1, b.age / b.life);
      positions.setXYZ(count, b.pos.x, b.pos.y, b.pos.z);
      bubbles.setXY(count, b.size * (1 + t * 0.6), 0.84 * (1 - t * t));
      count++;
    }
    geometry.setDrawRange(0, count);
    particles.material.uniforms.heightPx.value = height;
    positions.needsUpdate = bubbles.needsUpdate = true;
  }
  return { clear, update };
}
