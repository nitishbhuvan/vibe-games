import { readSaved } from '../utils/storage';
import React, { createContext, useContext, useState } from 'react';
import { useBatchedSave } from '../utils/useBatchedSave';
import type { AllGameStats, GameSessionStats } from '../games/types';

interface GameStatsContextType {
  stats: AllGameStats;
  recordPlay: (gameId: string) => void;
  updateHighScore: (gameId: string, score: number) => void;
  toggleFavorite: (gameId: string) => void;
  getGameStats: (gameId: string) => GameSessionStats;
}

const STORAGE_KEY = 'vibe_game_stats_v1';

const defaultStats: GameSessionStats = {
  playCount: 0,
  lastPlayed: null,
  highScore: 0,
  isFavorite: false,
};

const GameStatsContext = createContext<GameStatsContextType | undefined>(undefined);

export const GameStatsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [stats, setStats] = useState<AllGameStats>(() => {
    try {
      const saved = readSaved(STORAGE_KEY);
      const parsed = saved ? JSON.parse(saved) : null;
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  });

  useBatchedSave(STORAGE_KEY, React.useCallback(() => stats, [stats]));

  const recordPlay = React.useCallback((gameId: string) => {
    setStats((prev) => {
      const current = prev[gameId] || { ...defaultStats };
      return {
        ...prev,
        [gameId]: {
          ...current,
          playCount: current.playCount + 1,
          lastPlayed: Date.now(),
        },
      };
    });
  }, []);

  const updateHighScore = React.useCallback((gameId: string, score: number) => {
    setStats((prev) => {
      const current = prev[gameId] || { ...defaultStats };
      if (score > current.highScore) {
        return {
          ...prev,
          [gameId]: {
            ...current,
            highScore: score,
          },
        };
      }
      return prev;
    });
  }, []);

  const toggleFavorite = React.useCallback((gameId: string) => {
    setStats((prev) => {
      const current = prev[gameId] || { ...defaultStats };
      return {
        ...prev,
        [gameId]: {
          ...current,
          isFavorite: !current.isFavorite,
        },
      };
    });
  }, []);

  const getGameStats = (gameId: string): GameSessionStats => {
    return stats[gameId] || defaultStats;
  };

  return (
    <GameStatsContext.Provider
      value={{
        stats,
        recordPlay,
        updateHighScore,
        toggleFavorite,
        getGameStats,
      }}
    >
      {children}
    </GameStatsContext.Provider>
  );
};

export const useGameStats = (): GameStatsContextType => {
  const context = useContext(GameStatsContext);
  if (!context) {
    throw new Error('useGameStats must be used within a GameStatsProvider');
  }
  return context;
};
