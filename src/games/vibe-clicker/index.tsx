import { readSaved } from '../../utils/storage';
import React, { useState, useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import type { GameComponentProps } from '../types';
import { sounds } from '../../utils/audio';
import { useBatchedSave } from '../../utils/useBatchedSave';

interface Upgrade {
  id: string;
  name: string;
  cost: number;
  cps: number; // Coffee beans per second
  count: number;
  icon: string;
  description: string;
}

interface FloatingText {
  id: number;
  x: number;
  y: number;
  text: string;
}

const STORAGE_KEY = 'vibe_coffee_clicker_save_v1';

const INITIAL_UPGRADES: Upgrade[] = [
  { id: 'grinder', name: 'Manual Burr Grinder', cost: 15, cps: 1, count: 0, icon: '⚙️', description: 'Crushes beans steadily' },
  { id: 'french_press', name: 'French Press', cost: 100, cps: 5, count: 0, icon: '🫖', description: 'Rich, steeped goodness' },
  { id: 'espresso_machine', name: 'Italian Espresso Machine', cost: 1100, cps: 40, count: 0, icon: '⚡', description: 'High pressure 9-bar extraction' },
  { id: 'cold_brew', name: 'Nitro Cold Brew Tower', cost: 12000, cps: 260, count: 0, icon: '🧊', description: 'Smooth cascading nitro bubbles' },
  { id: 'ai_barista', name: 'AI Robot Barista', cost: 130000, cps: 1400, count: 0, icon: '🤖', description: 'Perfection in every micro-droplet' },
  { id: 'quantum_roast', name: 'Quantum Solar Roaster', cost: 1400000, cps: 8500, count: 0, icon: '☀️', description: 'Roasts with photon lasers' },
];

interface SaveData {
  beans: number;
  upgrades: { id: string; count: number; cost: number }[];
  lastSaved: number;
}

const VibeClickerGame: React.FC<GameComponentProps> = ({ onScoreUpdate, isMuted }) => {
  // Load saved state from LocalStorage
  const [beans, setBeans] = useState<number>(() => {
    try {
      const saved = readSaved(STORAGE_KEY);
      if (saved) {
        const parsed: SaveData = JSON.parse(saved);
        return typeof parsed.beans === 'number' ? parsed.beans : 0;
      }
    } catch (e) {
      console.warn('Failed to parse clicker save', e);
    }
    return 0;
  });

  const [upgrades, setUpgrades] = useState<Upgrade[]>(() => {
    try {
      const saved = readSaved(STORAGE_KEY);
      if (saved) {
        const parsed: SaveData = JSON.parse(saved);
        if (parsed.upgrades && Array.isArray(parsed.upgrades)) {
          return INITIAL_UPGRADES.map((def) => {
            const found = parsed.upgrades.find((u) => u.id === def.id);
            if (found) {
              return {
                ...def,
                count: found.count || 0,
                cost: found.cost || def.cost,
              };
            }
            return def;
          });
        }
      }
    } catch (e) {
      console.warn('Failed to parse upgrades save', e);
    }
    return INITIAL_UPGRADES;
  });

  const [floatingTexts, setFloatingTexts] = useState<FloatingText[]>([]);
  const [combo, setCombo] = useState<number>(1);
  const [mugScale, setMugScale] = useState<number>(1);

  const comboTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    sounds.setMuted(!!isMuted);
  }, [isMuted]);

  const saveData = React.useCallback((): SaveData => ({
    beans,
    upgrades: upgrades.map(({ id, count, cost }) => ({ id, count, cost })),
    lastSaved: Date.now(),
  }), [beans, upgrades]);
  const saved = useBatchedSave(STORAGE_KEY, saveData);

  const score = Math.floor(beans);
  useEffect(() => {
    onScoreUpdate?.(score);
  }, [score, onScoreUpdate]);

  // Beans per second calculation
  const totalBps = upgrades.reduce((acc, u) => acc + u.cps * u.count, 0);

  // Background Tick
  useEffect(() => {
    if (totalBps <= 0) return;
    const interval = setInterval(() => setBeans((prev) => prev + totalBps / 10), 100);
    return () => clearInterval(interval);
  }, [totalBps]);

  const handleMugClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.type === 'click' ? rect.width / 2 : e.clientX - rect.left;
    const y = e.type === 'click' ? rect.height / 2 : e.clientY - rect.top;

    // Increment combo
    setCombo((prev) => Math.min(prev + 0.1, 5));
    if (comboTimerRef.current) clearTimeout(comboTimerRef.current);
    comboTimerRef.current = setTimeout(() => setCombo(1), 1200);

    const gained = Math.round(1 * combo);
    setBeans((prev) => prev + gained);

    sounds.playPop();
    setMugScale(0.92);
    setTimeout(() => setMugScale(1), 100);

    // Floating text
    const newId = Date.now() + Math.random();
    setFloatingTexts((prev) => [...prev, { id: newId, x, y, text: `+${gained}` }]);
    setTimeout(() => {
      setFloatingTexts((prev) => prev.filter((item) => item.id !== newId));
    }, 800);
  };

  const buyUpgrade = (upgradeId: string) => {
    const upg = upgrades.find((u) => u.id === upgradeId);
    if (!upg || beans < upg.cost) return;

    sounds.playScore();
    setBeans((prev) => prev - upg.cost);

    setUpgrades((prev) =>
      prev.map((u) => {
        if (u.id === upgradeId) {
          return {
            ...u,
            count: u.count + 1,
            cost: Math.round(u.cost * 1.15),
          };
        }
        return u;
      })
    );

    if (upgradeId === 'quantum_roast') {
      confetti({ particleCount: 60, spread: 50 });
    }
  };

  const resetProgress = () => {
    if (window.confirm('Are you sure you want to reset your Coffee Clicker empire to start fresh?')) {
      setBeans(0);
      setUpgrades(INITIAL_UPGRADES);
      sounds.playPop();
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%', gap: '16px' }}>
      {/* Top Save & Info Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          width: '100%',
          maxWidth: '900px',
          padding: '10px 20px',
          background: 'var(--bg-card)',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--border-main)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>{saved === false ? 'Session only' : saved ? 'Saved on device' : 'Auto-save'}</span>
          <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--accent-primary)' }}>
            {Math.floor(beans).toLocaleString()} Beans • {upgrades.reduce((a, b) => a + b.count, 0)} Items Owned
          </span>
        </div>
        <button
          onClick={resetProgress}
          style={{
            padding: '4px 12px',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--bg-subtle)',
            color: 'var(--text-muted)',
            border: '1px solid var(--border-main)',
            fontSize: '0.75rem',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Reset Save
        </button>
      </div>

      {/* Main Game Grid (Responsive auto-fit stack on mobile) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))',
          gap: 'clamp(14px, 3vw, 24px)',
          width: '100%',
          maxWidth: '900px',
        }}
      >
        {/* Left Column: Big Mug & Stats */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            background: 'var(--bg-card)',
            padding: 'clamp(16px, 3vw, 24px)',
            borderRadius: 'var(--radius-lg)',
            border: '1px solid var(--border-main)',
            boxShadow: 'var(--shadow-md)',
            position: 'relative',
          }}
        >
          <div style={{ textAlign: 'center', marginBottom: '14px' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)' }}>TOTAL BEANS ROASTED</span>
            <h2
              style={{
                fontSize: 'clamp(2rem, 5vw, 2.5rem)',
                color: 'var(--accent-primary)',
                fontFamily: 'var(--font-mono)',
                margin: '2px 0',
              }}
            >
              {Math.floor(beans).toLocaleString()}
            </h2>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
              ⚡ {totalBps.toLocaleString()} beans / sec
            </span>
            {combo > 1 && (
              <div
                style={{
                  marginTop: '4px',
                  display: 'inline-block',
                  background: 'var(--accent-tag-bg)',
                  color: 'var(--accent-tag-text)',
                  padding: '2px 10px',
                  borderRadius: 'var(--radius-full)',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                }}
              >
                🔥 Combo: {combo.toFixed(1)}x
              </div>
            )}
          </div>

          {/* Giant Clickable Mug (Rapid pointerdown for mobile) */}
          <button
            type="button"
            aria-label="Roast coffee beans"
            onPointerDown={event => { if (event.button === 0) handleMugClick(event); }}
            onClick={event => { if (event.detail === 0) handleMugClick(event); }}
            style={{
              width: 'clamp(150px, 40vw, 200px)',
              height: 'clamp(150px, 40vw, 200px)',
              borderRadius: '50%',
              background: 'radial-gradient(circle, var(--accent-warm) 0%, var(--accent-primary) 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              boxShadow: '0 0 35px var(--accent-glow)',
              transform: `scale(${mugScale})`,
              transition: 'transform 0.08s ease',
              userSelect: 'none',
              position: 'relative',
              margin: '14px 0',
              touchAction: 'manipulation',
            }}
          >
            <span style={{ fontSize: 'clamp(3.8rem, 10vw, 5rem)', filter: 'drop-shadow(0 4px 10px rgba(0,0,0,0.3))' }}>☕</span>

            {/* Floating click scores */}
            {floatingTexts.map((ft) => (
              <span
                key={ft.id}
                style={{
                  position: 'absolute',
                  left: `${ft.x}px`,
                  top: `${ft.y}px`,
                  fontWeight: 800,
                  color: '#ffffff',
                  fontSize: '1.2rem',
                  textShadow: '0 2px 6px rgba(0,0,0,0.6)',
                  pointerEvents: 'none',
                  animation: 'float 0.8s ease-out forwards',
                }}
              >
                {ft.text}
              </span>
            ))}
          </button>

          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center', marginTop: 'auto' }}>
            Tap rapidly with multiple fingers to build your brew combo multiplier!
          </p>
        </div>

        {/* Right Column: Roastery Upgrades Shop */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            background: 'var(--bg-card)',
            padding: 'clamp(14px, 3vw, 20px)',
            borderRadius: 'var(--radius-lg)',
            border: '1px solid var(--border-main)',
            boxShadow: 'var(--shadow-md)',
            maxHeight: '520px',
            overflowY: 'auto',
          }}
        >
          <h3 style={{ fontSize: '1.1rem', marginBottom: '4px', color: 'var(--accent-primary)' }}>
            🏪 Roastery Equipment Shop
          </h3>

          {upgrades.map((u) => {
            const canAfford = beans >= u.cost;
            return (
              <div
                key={u.id}
                onClick={() => canAfford && buyUpgrade(u.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 14px',
                  borderRadius: 'var(--radius-md)',
                  background: canAfford ? 'var(--bg-subtle)' : 'transparent',
                  border: `1px solid ${canAfford ? 'var(--border-highlight)' : 'var(--border-main)'}`,
                  opacity: canAfford ? 1 : 0.6,
                  cursor: canAfford ? 'pointer' : 'not-allowed',
                  transition: 'all 0.15s ease',
                  minHeight: '44px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ fontSize: '1.4rem' }}>{u.icon}</span>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontWeight: 700, fontSize: '0.88rem' }}>{u.name}</span>
                      {u.count > 0 && (
                        <span
                          style={{
                            background: 'var(--accent-primary)',
                            color: '#fff',
                            fontSize: '0.72rem',
                            fontWeight: 800,
                            padding: '1px 6px',
                            borderRadius: 'var(--radius-full)',
                          }}
                        >
                          {u.count}
                        </span>
                      )}
                    </div>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>+{u.cps} beans/s</span>
                  </div>
                </div>

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    buyUpgrade(u.id);
                  }}
                  disabled={!canAfford}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 'var(--radius-sm)',
                    background: canAfford ? 'var(--accent-primary)' : 'var(--bg-card)',
                    color: canAfford ? '#ffffff' : 'var(--text-muted)',
                    border: '1px solid var(--border-main)',
                    fontWeight: 700,
                    fontSize: '0.8rem',
                    minHeight: '36px',
                  }}
                >
                  ☕ {u.cost.toLocaleString()}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default VibeClickerGame;
