import { clamp, laps, limit, wrap, type Track } from './tracks.ts';

export const controls = { left: false, right: false, brake: false, nitro: false };
export type Input = typeof controls;
export const upgrades = ['engine', 'tyres', 'nitro'] as const;
export type Upgrade = (typeof upgrades)[number];
export type Parts = Record<Upgrade, number>;
export const costs = [500, 950, 1600];
export const prizes = [1200, 900, 700, 550, 400, 300];
export const drivers = [
  { name: 'You', paint: 0xff4909 },
  { name: 'Rin', paint: 0x177bff },
  { name: 'Jules', paint: 0xffcd18 },
  { name: 'Niko', paint: 0x9a44ff },
  { name: 'Liv', paint: 0x12d2c3 },
  { name: 'Marco', paint: 0xf4f7ff },
];
export const topSpeed = (level: number) => 62 + level * 3;
export const tank = (level: number) => 3 + level * 0.65;
export function timeLabel(seconds: number) {
  const centis = Math.floor(seconds * 100);
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    pad(Math.floor(centis / 6000)) + ':' + pad(Math.floor(centis / 100) % 60) + '.' + pad(centis % 100)
  );
}

export const NITRO_CHEAT = 'NITRO';

export function stepCheatCode(buffer: string, key: string, code = NITRO_CHEAT) {
  if (key === 'Shift' || key === 'CapsLock') return { buffer, matched: false };
  if (key.length !== 1 || !/^[a-z]$/i.test(key)) return { buffer: '', matched: false };
  const next = (buffer + key.toUpperCase()).slice(-code.length);
  return next === code ? { buffer: '', matched: true } : { buffer: next, matched: false };
}

export class Race {
  track: Track;
  parts: Parts;
  unlimitedNitro: boolean;
  cars = drivers.map((driver, i) => ({
    ...driver,
    distance: -26 + i * 5,
    lane: i % 2 ? 2.4 : -2.4,
    speed: 0,
    lateral: 0,
    yaw: 0,
    finished: 0,
    contact: 0,
  }));
  player = this.cars[0];
  time = -3;
  rank = drivers.length;
  nitro: number;
  boosting = false;
  drifting = false;
  impact = 0;
  pickup = 0;
  // Lap 1 includes the short run from the starting grid to the line.
  lap = 1;
  seed: number;

  constructor(track: Track, parts: Parts, seed = Math.random() * 6, unlimitedNitro = false) {
    this.track = track;
    this.parts = parts;
    this.seed = seed;
    this.unlimitedNitro = unlimitedNitro;
    this.nitro = tank(parts.nitro);
  }

  get order() {
    return [...this.cars].sort((a, b) => b.distance - a.distance || a.finished - b.finished);
  }

  private drive(dt: number, input: Input) {
    const car = this.player;
    const turn = this.track.at(car.distance).turn;
    const steer = Number(input.right) - Number(input.left);
    const capacity = tank(this.parts.nitro);
    this.drifting = input.brake && !!steer && car.speed > 24;
    this.boosting = !input.brake && input.nitro && (this.unlimitedNitro || this.nitro > 0);
    const recharge = this.drifting && steer * turn > 0.002 ? 1.05 : 0.055;
    this.nitro = this.unlimitedNitro
      ? capacity
      : clamp(this.nitro + dt * (this.boosting ? -1 : input.nitro ? 0 : recharge), 0, capacity);
    const max = topSpeed(this.parts.engine);
    const accel = 16 + this.parts.engine * 1.5 - (7 * car.speed) / max;
    const dv = input.brake
      ? this.drifting
        ? -8
        : -32
      : this.boosting
        ? 30
        : car.speed > max
          ? -15
          : accel;
    car.speed = clamp(car.speed + dv * dt, 0, max + 23);
    // Work in road coordinates. The steering assist follows the road tangent,
    // leaving the driver to oppose the outward slide and find the racing line.
    const grip = 1 + this.parts.tyres * 0.1;
    const push = clamp((turn * car.speed * car.speed * 0.22) / grip, -21, 21);
    const steering = steer * Math.min(car.speed * 0.46, this.drifting ? 19 : 13);
    const lateral = steering - push * (this.drifting ? 0.62 : 1);
    car.lateral += (lateral - car.lateral) * (1 - Math.exp(-dt * 7 * grip));
    const angle = clamp(car.lateral * 0.014 + steer * (this.drifting ? 0.29 : 0.045), -0.42, 0.42);
    car.yaw += (angle - car.yaw) * (1 - Math.exp(-dt * 9));
    const prev = car.distance;
    this.advance(car, dt, turn);
    for (const pad of this.track.pads) {
      const d = pad.d + (this.lap - 1) * this.track.length;
      if (prev < d && car.distance >= d && Math.abs(car.lane - pad.lane) < 2.5) {
        this.nitro = Math.min(capacity, this.nitro + 1.35);
        this.pickup = 0.7;
      }
    }
    this.lap = clamp(1 + Math.floor(car.distance / this.track.length), 1, laps);
  }

  private advance(car: Race['player'], dt: number, turn: number) {
    car.lane += car.lateral * dt;
    if (Math.abs(car.lane) > limit) {
      const side = Math.sign(car.lane);
      if (car.contact <= 0) {
        car.speed *= 0.71;
        car.contact = 0.52;
        if (car === this.player) this.impact = 0.32;
      }
      car.lateral = -side * 6;
      car.lane = side * (limit - 0.18);
    }
    car.distance += (dt * car.speed) / clamp(1 - turn * car.lane, 0.86, 1.14);
    car.contact = Math.max(0, car.contact - dt);
  }

  private opponent(car: Race['player'], i: number, dt: number) {
    const { at, length } = this.track;
    const turn = at(car.distance).turn;
    const ahead = at(car.distance + car.speed * 0.68).turn;
    const bend = Math.max(Math.abs(turn), Math.abs(ahead));
    const wave = Math.sin(this.seed + i * 5 + car.distance / 92);
    let lane = clamp(ahead * 235 + wave * 2.2 + (i % 2 ? 1.6 : -1.6), -6, 6);
    let speed = 53 + ((i * 7) % 5) * 1.95 + wave * 2 - Math.max(0, bend - 0.004) * 840;
    for (const other of this.cars) {
      if (other === car || other.finished) continue;
      const gap = wrap(other.distance - car.distance + length / 2, length) - length / 2;
      if (gap <= 0 || gap > 26 || Math.abs(other.lane - car.lane) > 2.6) continue;
      const side = Math.abs(other.lane) > 4 ? -Math.sign(other.lane) : car.lane > other.lane ? 1 : -1;
      lane = clamp(other.lane + side * 3.6, -6.6, 6.6);
      if (gap < 8) speed = Math.min(speed, other.speed * 0.96);
    }
    car.speed += clamp(Math.max(speed, 23) - car.speed, -24 * dt, (14 - i * 0.65 - car.speed * 0.065) * dt);
    car.lateral = clamp((lane - car.lane) * 2.3, -7, 7) * Math.min(car.speed / 12, 1);
    car.yaw = car.lateral * 0.022;
    this.advance(car, dt, turn);
  }

  private contacts() {
    const len = this.track.length;
    for (let i = 0; i < this.cars.length; i++) {
      const a = this.cars[i];
      for (let j = i + 1; j < this.cars.length; j++) {
        const b = this.cars[j];
        if (a.finished || b.finished) continue;
        const gap = wrap(b.distance - a.distance + len / 2, len) - len / 2;
        const offset = b.lane - a.lane;
        if (Math.abs(gap) >= 4.6 || Math.abs(offset) >= 2.1) continue;
        if (Math.abs(gap) > 3 && Math.abs(offset) < 1.65) {
          const [front, back] = gap > 0 ? [b, a] : [a, b];
          back.distance -= 4.6 - Math.abs(gap);
          if (back.speed > front.speed) {
            const delta = back.speed - front.speed;
            back.speed -= delta * 0.82;
            front.speed += delta * 0.18;
          }
        } else {
          const move = (Math.sign(offset || 1) * (2.1 - Math.abs(offset))) / 2;
          a.lane = clamp(a.lane - move, -limit, limit);
          b.lane = clamp(b.lane + move, -limit, limit);
          a.lateral -= move * 5;
          b.lateral += move * 5;
        }
      }
    }
  }

  // Caller subdivides long frames so cars cannot tunnel through each other.
  step(dt: number, input: Input) {
    if (this.player.finished) return;
    this.time += dt;
    if (this.time < 0) return;
    this.impact = Math.max(0, this.impact - dt);
    this.pickup = Math.max(0, this.pickup - dt);
    this.drive(dt, input);
    for (let i = 1; i < this.cars.length; i++) {
      const car = this.cars[i];
      if (!car.finished) this.opponent(car, i, dt);
    }
    this.contacts();
    const finish = this.track.length * laps;
    this.rank = 1;
    for (const car of this.cars) {
      if (!car.finished && car.distance >= finish) {
        car.finished = this.time - (car.distance - finish) / Math.max(1, car.speed);
        car.distance = finish;
      }
      if (
        car.distance > this.player.distance ||
        (this.player.finished && car.finished && car.finished < this.player.finished)
      )
        this.rank++;
    }
  }
}
