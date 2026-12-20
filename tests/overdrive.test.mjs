// Run with node --experimental-strip-types --test tests/overdrive.test.mjs on Node 22.6+.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Race, controls, costs, tank, topSpeed } from '../src/games/overdrive/race.ts';
import { layouts, makeTrack, laps, limit } from '../src/games/overdrive/tracks.ts';
import { buy, reward } from '../src/games/overdrive/profile.ts';
import {
  frameBudget,
  loadGraphics,
  presets,
  qualities,
  saveGraphics,
} from '../src/games/overdrive/graphics.ts';
import { writeSaved } from '../src/utils/storage.ts';

const stock = { engine: 0, tyres: 0, nitro: 0 };
const dt = 1 / 120;

test('graphics default to Performance and remember valid settings', () => {
  const key = 'vibe-overdrive-graphics-v1';
  for (const invalid of ['{', 'null', '{"quality":"Auto","showFps":"false"}']) {
    writeSaved(key, invalid);
    assert.deepEqual(loadGraphics(), { quality: 'Performance', showFps: false });
  }
  const choice = { quality: 'Balanced', showFps: true };
  saveGraphics(choice);
  assert.deepEqual(loadGraphics(), choice);
});

test('each preset reduces resolution under load and recovers after sustained smooth frames', () => {
  assert.deepEqual(qualities, ['Performance', 'Balanced', 'High']);
  for (const quality of qualities) {
    const { scale, floor } = presets[quality];
    const budget = frameBudget(quality);
    const run = (fps, frames) => {
      for (let frame = 0; frame < frames; frame++) budget.sample(1 / fps);
    };
    assert.equal(budget.resolution, scale);
    run(48, 40);
    assert.equal(budget.resolution, scale);
    run(48, 40);
    assert.ok(budget.resolution < scale);
    run(30, 150);
    assert.equal(budget.resolution, floor);
    assert.equal(budget.fps, 30);
    run(60, 120);
    assert.equal(budget.resolution, floor);
    run(120, 3600);
    assert.equal(budget.fps, 120);
    assert.equal(budget.resolution, scale);
  }
});

test('all ten circuits are distinct closed loops with a reachable finish', () => {
  assert.equal(new Set(layouts.map((l) => JSON.stringify(l.points))).size, 10);
  for (const layout of layouts) {
    const track = makeTrack(layout);
    assert.deepEqual(track.at(0), track.at(track.length));
    assert.deepEqual(track.at(-1), track.at(track.length - 1));
    const race = new Race(track, stock, 1);
    const p = race.player;
    let input = controls;
    for (let i = 0; i < 120 * 150 && !p.finished; i++) {
      // Steer in short taps toward the apex and brake in tight turns.
      if (i % 12 === 0) {
        const aim = track.at(p.distance + 12).turn * 750 - p.lane * 2 - p.lateral * 0.5;
        input = {
          left: aim < -4,
          right: aim > 4,
          brake: Math.abs(aim) > 14,
          nitro: Math.abs(aim) < 2 && p.speed > 40,
        };
      }
      race.step(dt, input);
      assert.ok(Math.abs(p.lane) <= limit);
    }
    assert.equal(race.lap, laps, layout.name);
    assert.equal(p.distance, track.length * laps);
    assert.ok(p.finished > 0);
    assert.equal(race.order.indexOf(p) + 1, race.rank);
    assert.ok(race.rank <= 3, layout.name);
    assert.ok(race.cars.slice(1).every((c) => c.distance > track.length));
    const time = race.time;
    race.step(dt, controls);
    assert.equal(race.time, time);
  }
});

test('countdown, auto throttle, manual brake, boost and drift recharge', () => {
  const track = makeTrack(layouts[0]);
  const race = new Race(track, stock, 0);
  const p = race.player;
  for (let i = 0; i < 350; i++) race.step(dt, controls);
  assert.equal(p.speed, 0);
  for (let i = 0; i < 120; i++) race.step(dt, controls);
  const kmh = p.speed * 3.6;
  assert.ok(kmh > 0);
  race.step(dt, { ...controls, brake: true });
  assert.ok(p.speed * 3.6 < kmh);
  for (let i = 0; i < 100; i++) race.step(dt, { ...controls, nitro: true });
  assert.ok(race.nitro < tank(0));
  const before = race.nitro;
  const turn = track.frames.findIndex((f) => f.turn > 0.006);
  p.distance = turn * 2;
  p.speed = 44;
  race.step(dt, { ...controls, right: true, brake: true });
  assert.ok(race.drifting);
  assert.ok(race.nitro > before);
  p.distance = track.pads[0].d - 0.01;
  p.lane = track.pads[0].lane;
  race.step(dt, controls);
  assert.equal(race.nitro, tank(0));
});

test('idle car loses speed on the barrier and AI can win', () => {
  const race = new Race(makeTrack(layouts[0]), stock, 0);
  let collision = false;
  for (let i = 0; i < 120 * 140 && !race.player.finished; i++) {
    const speed = race.player.speed;
    race.step(dt, controls);
    if (race.impact && race.player.speed < speed * 0.8) collision = true;
  }
  assert.ok(collision);
  assert.equal(race.rank, 6);
  assert.ok(race.cars.every((c) => c.finished > 0));
});

test('payouts, personal bests, insufficient credits and upgrade caps', () => {
  const fresh = { credits: 0, parts: stock, best: {} };
  assert.equal(buy(fresh, 'engine'), fresh);
  let profile = reward(fresh, 'Bay Loop', 1, 70);
  profile = reward(profile, 'Bay Loop', 6, 80);
  assert.equal(profile.best['Bay Loop'], 70);
  assert.equal(profile.credits, 1500);
  profile = buy(profile, 'engine');
  assert.equal(profile.credits, 1500 - costs[0]);
  assert.ok(topSpeed(profile.parts.engine) > topSpeed(0));
  profile = { ...profile, credits: 5000 };
  for (let i = 0; i < costs.length; i++) profile = buy(profile, 'nitro');
  assert.equal(buy(profile, 'nitro'), profile);
  assert.equal(profile.parts.nitro, costs.length);
  assert.ok(tank(profile.parts.nitro) > tank(0));
});
