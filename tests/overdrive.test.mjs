// Run with node --experimental-strip-types --test tests/overdrive.test.mjs on Node 22.6+.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Texture } from 'three';
import { makeCar } from '../src/games/overdrive/car.ts';
import { makeCar as makeOriginalCar } from '../src/games/overdrive/performance/car.ts';
import { makeReflections } from '../src/games/overdrive/reflections.ts';
import { Race, controls, costs, stepCheatCode, tank, topSpeed } from '../src/games/overdrive/race.ts';
import { layouts, makeTrack, laps, limit } from '../src/games/overdrive/tracks.ts';
import { buy, reward } from '../src/games/overdrive/profile.ts';
import {
  frameBudget,
  loadGraphics,
  mobilePresets,
  presets,
  qualities,
  renderRatio,
  saveGraphics,
} from '../src/games/overdrive/graphics.ts';
import { writeSaved } from '../src/utils/storage.ts';

const stock = { engine: 0, tyres: 0, nitro: 0 };
const dt = 1 / 120;

test('graphics default to Performance on touch and Balanced on desktop, respecting saved settings', () => {
  const key = 'vibe-overdrive-graphics-v1';
  for (const invalid of ['{', 'null', '{"quality":"Auto","showFps":"false"}']) {
    writeSaved(key, invalid);
    assert.deepEqual(loadGraphics(true), { quality: 'Performance', showFps: false });
    assert.deepEqual(loadGraphics(false), { quality: 'Balanced', showFps: false });
  }
  for (const quality of qualities) {
    const choice = { quality, showFps: true };
    saveGraphics(choice);
    assert.deepEqual(loadGraphics(true), choice);
    assert.deepEqual(loadGraphics(false), choice);
  }
});

const triangles = (model) => {
  let total = 0;
  model.group.traverseVisible((obj) => {
    if (obj.isMesh) total += (obj.geometry.index?.count ?? obj.geometry.attributes.position.count) / 3;
  });
  return total;
};

test('Performance keeps the original orange player and lightweight rival meshes', () => {
  const race = new Race(makeTrack(layouts[0]), stock);
  assert.equal(race.player.paint, 0xff4909);
  // The number plate and contact shadow only need a drawing surface during construction.
  const previous = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {} }) }) };
  try {
    for (const [index, expected] of [
      [0, 2892],
      [1, 2652],
    ]) {
      const model = makeOriginalCar(race.cars[index].paint, new Texture(), new Texture(), index === 0);
      model.flames.visible = false;
      assert.equal(triangles(model), expected);
    }
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
});

test('Balanced and High keep mobile pixel caps and desktop scaling', () => {
  for (const quality of ['Balanced', 'High']) {
    const { pixels, scale } = mobilePresets[quality];
    assert.equal(renderRatio(320, 480, 1, scale, pixels), 1);
    assert.ok(renderRatio(1600, 1200, 2, scale, pixels) ** 2 * 1600 * 1200 <= pixels + 1);
  }
  for (const quality of ['Balanced', 'High']) {
    const desktop = presets[quality].scale;
    assert.equal(renderRatio(1024, 576, 1, desktop), desktop);
    assert.equal(renderRatio(390, 650, 2, desktop), desktop * 1.65);
  }
});

test('Balanced mobile rivals simplify beyond the detail range and switch back without flicker', () => {
  const args = [0xf91100, makeReflections('Day', 'Balanced'), new Texture(), 2, 'Day'];
  const desktop = makeCar(...args);
  const { detailRange } = mobilePresets.Balanced;
  const mobile = makeCar(...args, detailRange);
  assert.equal(desktop.updateDetail, undefined);
  const full = triangles(desktop);
  mobile.updateDetail(detailRange - 1);
  assert.equal(triangles(mobile), full);
  mobile.updateDetail(detailRange + 1);
  const distant = triangles(mobile);
  assert.ok(distant > 0 && distant < full / 5);
  mobile.updateDetail(detailRange - 1);
  assert.equal(triangles(mobile), distant);
  mobile.updateDetail(detailRange - 3);
  assert.equal(triangles(mobile), full);
});

test('Balanced and High reduce resolution under load and recover after sustained smooth frames', () => {
  assert.deepEqual(qualities, ['Performance', 'Balanced', 'High']);
  for (const settings of [presets, mobilePresets]) {
    for (const quality of ['Balanced', 'High']) {
      const { scale, floor } = settings[quality];
      const budget = frameBudget(quality, settings === mobilePresets);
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

test('NITRO cheat code detector and unlimited nitro race behavior', () => {
  const type = (seq) => {
    let buffer = '';
    let matched = false;
    for (const key of seq) {
      const res = stepCheatCode(buffer, key);
      buffer = res.buffer;
      if (res.matched) matched = true;
    }
    return matched;
  };
  assert.equal(type(['n', 'i', 't', 'r', 'o']), true);
  assert.equal(type(['Shift', 'N', 'I', 'T', 'R', 'O']), true);
  assert.equal(type(['a', 'd', 'N', 'i', 't', 'r', 'o']), true);
  assert.equal(type(['n', 'i', ' ', 't', 'r', 'o']), false);
  assert.equal(type(['n', 'i', 'ArrowLeft', 't', 'r', 'o']), false);

  const track = makeTrack(layouts[0]);
  const race = new Race(track, stock, 0, true);
  for (let i = 0; i < 360; i++) race.step(dt, controls);
  // Hold nitro well past the normal 3-second tank capacity.
  for (let i = 0; i < 120 * 6; i++) race.step(dt, { ...controls, nitro: true });
  assert.equal(race.boosting, true);
  assert.equal(race.nitro, tank(0));
});
