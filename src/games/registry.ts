import { deepSignal } from './deep-signal/metadata';
import type { GameCategory, GameMetadata } from './types';
import { turboDriftMetadata } from './turbo-drift/metadata';
import { coffee2048Metadata } from './coffee-2048/metadata';
import { neonSnakeMetadata } from './neon-snake-io/metadata';
import { dualPongMetadata } from './dual-pong/metadata';
import { vibeClickerMetadata } from './vibe-clicker/metadata';
import { retroJumpMetadata } from './retro-jump/metadata';
import { pythonMazeMetadata } from './python-runner-demo/metadata';
import { roninTwilightMetadata } from './ronin-twilight/metadata';
import { overdrive } from './overdrive/metadata';

// Master list of all available games on Vibe Games
export const ALL_GAMES: GameMetadata[] = [
  overdrive,
  roninTwilightMetadata,
  turboDriftMetadata,
  coffee2048Metadata,
  neonSnakeMetadata,
  dualPongMetadata,
  vibeClickerMetadata,
  retroJumpMetadata,
  pythonMazeMetadata,
  deepSignal,
];

export const getGameById = (id: string): GameMetadata | undefined => {
  return ALL_GAMES.find((g) => g.id.toLowerCase() === id.toLowerCase());
};

export function findGames(query: string, category: GameCategory = 'all') {
  const term = query.trim().toLowerCase();
  return ALL_GAMES.filter(game =>
    (category === 'all' || game.categories.includes(category)) &&
    [game.title, game.description, game.tagline, ...game.categories]
      .some(field => field.toLowerCase().includes(term))
  );
}
