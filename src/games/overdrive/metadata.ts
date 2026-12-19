import { lazy } from 'react';
import type { GameMetadata } from '../types';
import cover from './overdrive.webp';

export const overdrive: GameMetadata = {
  id: 'overdrive',
  title: 'Overdrive',
  tagline: 'Chase the podium from Tokyo to Monaco',
  description:
    'Race five AI drivers on ten street circuits in Tokyo, Miami and Monaco. Choose your light, beat your best time and invest your winnings in the garage.',
  instructions: [
    'Pick a city and use the route arrows to switch circuits. Each race lasts two laps.',
    'Your car accelerates automatically. Brake while turning at speed to drift and build nitro.',
    'Drive over blue arrows to refill nitro. Boost on straights and pass rivals on the inside.',
    'Finish to bank credits. Upgrade your engine, tyres and nitro tank between races.',
  ],
  categories: ['racing', 'action'],
  thumbnail: '🏁',
  cover,
  accentColor: '#ff6834',
  badge: 'New',
  author: 'Vibe Games',
  rating: 4.9,
  controls: [
    { key: 'A D / ← →', action: 'Steer' },
    { key: 'S / ↓', action: 'Brake or drift' },
    { key: 'Space / Shift', action: 'Nitro' },
    { key: 'P / Esc', action: 'Pause' },
  ],
  type: 'canvas',
  component: lazy(() => import('./index')),
};
