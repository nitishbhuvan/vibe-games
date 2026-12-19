import { readSaved, writeSaved } from '../../utils/storage.ts';
import { costs, prizes, type Parts, type Upgrade } from './race.ts';

export interface Profile {
  credits: number;
  parts: Parts;
  best: Record<string, number>;
}

const key = 'vibe-overdrive-v1';

export function loadProfile(): Profile {
  const fresh: Profile = { credits: 0, parts: { engine: 0, tyres: 0, nitro: 0 }, best: {} };
  try {
    const saved = JSON.parse(readSaved(key) || '{}');
    if (Number.isSafeInteger(saved.credits) && saved.credits >= 0) fresh.credits = saved.credits;
    for (const id of Object.keys(fresh.parts) as Upgrade[]) {
      const level = saved.parts?.[id];
      if (Number.isInteger(level) && level >= 0 && level <= costs.length) fresh.parts[id] = level;
    }
    for (const [id, time] of Object.entries(saved.best || {})) {
      if (typeof time === 'number' && Number.isFinite(time) && time > 0) fresh.best[id] = time;
    }
  } catch {
    return fresh;
  }
  return fresh;
}

export function buy(profile: Profile, id: Upgrade) {
  const level = profile.parts[id];
  const price = costs[level];
  if (!price || profile.credits < price) return profile;
  return { ...profile, credits: profile.credits - price, parts: { ...profile.parts, [id]: level + 1 } };
}

export function reward(profile: Profile, name: string, rank: number, time: number) {
  return {
    ...profile,
    credits: profile.credits + prizes[rank - 1],
    best: { ...profile.best, [name]: Math.min(profile.best[name] ?? Infinity, time) },
  };
}

export const saveProfile = (profile: Profile) => writeSaved(key, JSON.stringify(profile));
