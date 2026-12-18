import React, { useLayoutEffect, useRef } from 'react';
import { ALL_GAMES, findGames } from '../games/registry';
import type { GameCategory } from '../games/types';
import { GAME_CATEGORIES, getCategoryInfo } from '../games/categories';
import { GameCard } from '../components/GameCard';
import { useGameStats } from '../context/GameStatsContext';
import { History, Play, Search } from 'lucide-react';
import { GameLink } from '../components/GameLink';

interface HomePageProps {
  selectedCategory: GameCategory;
  onSelectCategory: (cat: GameCategory) => void;
  searchQuery: string;
  onClearSearch: () => void;
}

export const HomePage: React.FC<HomePageProps> = React.memo(function HomePage({
  selectedCategory,
  onSelectCategory,
  searchQuery,
  onClearSearch,
}) {
  const { stats, getGameStats, toggleFavorite } = useGameStats();

  const categories = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const strip = categories.current;
    const chosen = strip?.querySelector('button[aria-pressed=true]');
    if (strip && chosen) strip.scrollLeft += chosen.getBoundingClientRect().left - strip.getBoundingClientRect().left;
  }, [selectedCategory]);

  const filteredGames = findGames(searchQuery, selectedCategory);
  const currentCatInfo = getCategoryInfo(selectedCategory);
  const recent = ALL_GAMES.filter(game => stats[game.id]?.lastPlayed)
    .sort((a, b) => stats[b.id].lastPlayed! - stats[a.id].lastPlayed!)
    .slice(0, 3);

  return (
    <div className="library">
      {!searchQuery && selectedCategory === 'all' && recent.length > 0 && (
        <section aria-labelledby="recent-heading" className="play-again">
          <h2 id="recent-heading"><History size={20} />Play again</h2>
          <div className="recent-games">
            {recent.map(game => (
              <GameLink key={game.id} to={`/game/${game.id}`} id={`recent-${game.id}`}>
                <span aria-hidden="true">{game.thumbnail}</span>
                <strong>{game.title}</strong>
                <Play size={16} fill="currentColor" />
              </GameLink>
            ))}
          </div>
        </section>
      )}

      {/* Category Pills Bar (Smooth Touch Scroll) */}
      <div
        ref={categories}
        className="no-scrollbar"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          overflowX: 'auto',
          paddingBottom: '4px',
          WebkitOverflowScrolling: 'touch',
          scrollSnapType: 'x mandatory',
        }}
      >
        {GAME_CATEGORIES.map((cat) => {
          const isSelected = selectedCategory === cat.id;
          return (
            <button
              key={cat.id}
              aria-pressed={isSelected}
              onClick={() => onSelectCategory(cat.id)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                minHeight: '44px',
                padding: '8px 16px',
                borderRadius: 'var(--radius-full)',
                background: isSelected ? 'var(--accent-primary)' : 'var(--bg-card)',
                color: isSelected ? 'var(--text-inverse)' : 'var(--text-secondary)',
                fontWeight: isSelected ? 700 : 500,
                fontSize: '0.86rem',
                border: isSelected ? '1px solid var(--accent-primary)' : '1px solid var(--border-main)',
                boxShadow: isSelected ? 'var(--shadow-glow)' : 'var(--shadow-sm)',
                whiteSpace: 'nowrap',
                transition: 'all var(--transition-fast)',
                scrollSnapAlign: 'start',
                flexShrink: 0,
              }}
            >
              <span>{cat.icon}</span>
              <span>{cat.name}</span>
            </button>
          );
        })}
      </div>

      {/* Active filter */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <div>
          <h1 style={{ fontSize: 'clamp(1.2rem, 3vw, 1.5rem)', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span>{currentCatInfo.icon}</span>
            <span>{searchQuery ? `Search: "${searchQuery}"` : currentCatInfo.name}</span>
            <span
              style={{
                fontSize: '0.8rem',
                fontWeight: 600,
                padding: '2px 8px',
                borderRadius: 'var(--radius-full)',
                background: 'var(--accent-tag-bg)',
                color: 'var(--accent-tag-text)',
              }}
            >
              {filteredGames.length}
            </span>
          </h1>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
            {searchQuery
              ? `Searching in ${currentCatInfo.name}`
              : currentCatInfo.description}
          </p>
        </div>
      </div>

      {/* Games Grid (Zero horizontal overflow on narrow mobile) */}
      {filteredGames.length > 0 ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))',
            gap: 'clamp(16px, 3vw, 24px)',
          }}
        >
          {filteredGames.map(game => (
            <GameCard
              key={game.id}
              game={game}
              stats={getGameStats(game.id)}
              toggleFavorite={toggleFavorite}
            />
          ))}
        </div>
      ) : (
        /* Empty State */
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '60px 20px',
            background: 'var(--bg-card)',
            borderRadius: 'var(--radius-lg)',
            border: '1px dashed var(--border-highlight)',
            textAlign: 'center',
            gap: '16px',
          }}
        >
          <Search size={40} style={{ color: 'var(--text-muted)' }} />
          <h3 style={{ fontSize: '1.3rem' }}>No games found</h3>
          <p style={{ color: 'var(--text-muted)', maxWidth: '380px' }}>
            We couldn't find any games matching your current search or category filter.
          </p>
          <button
            onClick={() => {
              onClearSearch();
              onSelectCategory('all');
            }}
            style={{
              padding: '10px 22px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--accent-primary)',
              color: '#ffffff',
              fontWeight: 700,
            }}
          >
            Clear Filters & View All
          </button>
        </div>
      )}
    </div>
  );
});
