import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  CircleGauge,
  CircleDot,
  Coins,
  Flag,
  Gamepad2,
  Minimize2,
  Moon,
  Route,
  Settings2,
  Shuffle,
  Sun,
  Sunset,
  Timer,
  Trophy,
  Users,
  Wrench,
  Zap,
} from 'lucide-react';
import type { GameComponentProps } from '../types';
import { ignoreShortcut } from '../../utils/keyboard';
import { cities, layouts, laps, lights, makeTrack, wrap, type Light, type Track } from './tracks.ts';
import { costs, prizes, stepCheatCode, tank, timeLabel, topSpeed, upgrades, type Race } from './race.ts';
import { buy, loadProfile, reward, saveProfile } from './profile.ts';
import { ignition } from './sound.ts';
import { Event, Instructions, MiniMap } from './Event.tsx';
import { GraphicsControls } from './GraphicsControls.tsx';
import { loadGraphics, saveGraphics, touchFirst, type Graphics } from './graphics.ts';
import '@fontsource/barlow-condensed/latin-600-italic.css';
import '@fontsource/barlow-condensed/latin-800-italic.css';
import './style.css';

const occasions = [
  { name: 'Day', icon: Sun },
  { name: 'Sunset', icon: Sunset },
  { name: 'Night', icon: Moon },
  { name: 'Random', icon: Shuffle },
] as const;
const partInfo = {
  engine: {
    icon: CircleGauge,
    label: 'Engine',
    stat: (n: number) => Math.round(topSpeed(n) * 3.6) + ' km/h',
  },
  tyres: { icon: CircleDot, label: 'Tyres', stat: (n: number) => 100 + 10 * n + '% grip' },
  nitro: { icon: Zap, label: 'Nitro', stat: (n: number) => Number(tank(n).toFixed(2)) + ' s boost' },
};
const circuitList = cities.map((city) => layouts.filter((l) => l.city === city));
type Page = 'select' | 'garage' | 'help' | 'graphics' | 'race' | 'results';
interface Result {
  place: number;
  time: number;
  order: string[];
  record: boolean;
}

function EventInfo({ track, best }: { track: Track; best?: number }) {
  return (
    <div className="od-facts">
      <span>
        <Route />
        {((track.length * laps) / 1000).toFixed(2)} km
      </span>
      <span>
        <Flag />
        {laps} laps
      </span>
      <span>
        <Users />6 drivers
      </span>
      {best && (
        <span>
          <Timer />
          {timeLabel(best)}
        </span>
      )}
    </div>
  );
}

export default function Overdrive({ isMuted, onGameOver }: GameComponentProps) {
  const [page, setPage] = useState<Page>('select');
  const [city, choose] = useState(0);
  const [route, setRoute] = useState(0);
  const [event, startEvent] = useState<{ light: Light; id: number }>({ light: 'Night', id: 0 });
  const [result, setResult] = useState<Result>();
  const [profile, setProfile] = useState(loadProfile);
  const [graphics, setGraphics] = useState(loadGraphics);
  const [selectedTime, selectTime] = useState<Light | 'Random'>();
  const time = selectedTime ?? (graphics.quality === 'Performance' ? 'Night' : 'Day');
  const changeGraphics = (next: Graphics) => {
    setGraphics(next);
    saveGraphics(next);
  };
  const [temporary, setTemporary] = useState(false);
  const [unlimitedNitro, setUnlimitedNitro] = useState(false);
  const circuits = circuitList[city];
  const track = useMemo(() => makeTrack(circuits[route]), [circuits, route]);
  const name = track.layout.name;
  const sound = useRef<ReturnType<typeof ignition>>(undefined);
  const goBack = useCallback(() => setPage('select'), []);
  useEffect(
    () => () => {
      sound.current?.close();
    },
    [],
  );
  useEffect(() => {
    if (touchFirst()) return;
    let buffer = '';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || ignoreShortcut(e) || touchFirst()) return;
      const step = stepCheatCode(buffer, e.key);
      buffer = step.buffer;
      if (step.matched) setUnlimitedNitro(true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  useEffect(() => {
    if (page === 'race') return;
    sound.current?.close();
    sound.current = undefined;
    const back = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.repeat) goBack();
    };
    window.addEventListener('keydown', back);
    return () => window.removeEventListener('keydown', back);
  }, [page, goBack]);
  const begin = () => {
    sound.current?.close();
    try {
      sound.current = ignition();
    } catch {
      sound.current = undefined;
    }
    const light = time === 'Random' ? lights[Math.floor(Math.random() * lights.length)] : time;
    startEvent((prev) => ({ light, id: prev.id + 1 }));
    setPage('race');
  };
  const save = useCallback((next: typeof profile) => {
    setTemporary(!saveProfile(next));
    setProfile(next);
  }, []);
  const finish = useCallback(
    (race: Race) => {
      const t = race.player.finished;
      setResult({
        place: race.rank,
        time: t,
        record: !profile.best[name] || t < profile.best[name],
        order: race.order.map((c) => c.name),
      });
      save(reward(profile, name, race.rank, t));
      setPage('results');
      onGameOver?.(prizes[race.rank - 1]);
    },
    [name, onGameOver, profile, save],
  );
  const credits = (
    <span className="od-money">
      <Coins size={19} />
      {profile.credits.toLocaleString('en-US')} CR
    </span>
  );
  const back = (
    <button className="od-dark" onClick={goBack}>
      <ArrowLeft />
      Race setup
    </button>
  );
  const exitFullscreen = (
    <button
      type="button"
      className="od-dark od-square od-exit"
      aria-label="Exit fullscreen"
      title="Exit fullscreen"
      onClick={() => {
        if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      }}
    >
      <Minimize2 />
    </button>
  );
  const change = (delta: number) => setRoute(wrap(route + delta, circuits.length));
  return (
    <section className="od" aria-label="Overdrive" data-city={cities[city]}>
      {page === 'race' ? (
        <Event
          key={event.id}
          track={track}
          light={event.light}
          parts={profile.parts}
          graphics={graphics}
          changeGraphics={changeGraphics}
          best={profile.best[name]}
          muted={!!isMuted}
          unlimitedNitro={unlimitedNitro}
          audio={sound}
          finish={finish}
          restart={begin}
          quit={goBack}
        />
      ) : (
        <div className={'od-screen od-' + page}>
          {page === 'select' ? (
            <>
              <div className="od-nav">
                <div className="od-logo">
                  <svg viewBox="0 0 48 32" aria-hidden="true">
                    <path d="M0 31 16 1h6L6 31zm10 0L26 1h8L18 31zm12 0L38 1h10L32 31z" />
                  </svg>
                  OVERDRIVE
                </div>
                {credits}
                <button type="button" className="od-dark od-garage-btn" onClick={() => setPage('garage')}>
                  <Wrench />
                  Garage
                </button>
                <button
                  type="button"
                  className="od-dark od-graphics-btn"
                  aria-label="Graphics"
                  title="Graphics"
                  onClick={() => setPage('graphics')}
                >
                  <Settings2 />
                  <span>Graphics</span>
                </button>
                <button
                  className="od-dark od-square"
                  aria-label="Controls"
                  title="Controls"
                  onClick={() => setPage('help')}
                >
                  <Gamepad2 />
                </button>
                {exitFullscreen}
              </div>
              <div className="od-stage-info" aria-live="polite">
                <MiniMap track={track} />
                <h2 key={name}>{name}</h2>
                <EventInfo track={track} best={profile.best[name]} />
                <div className="od-route">
                  <button
                    aria-label="Previous circuit"
                    className="od-dark od-square"
                    onClick={() => change(-1)}
                  >
                    <ChevronLeft />
                  </button>
                  <span>
                    Circuit {route + 1} / {circuits.length}
                  </span>
                  <button aria-label="Next circuit" className="od-dark od-square" onClick={() => change(1)}>
                    <ChevronRight />
                  </button>
                </div>
              </div>
              <div className="od-cities">
                {cities.map((location, i) => (
                  <button
                    key={location}
                    aria-pressed={city === i}
                    onClick={() => {
                      if (i !== city) {
                        choose(i);
                        setRoute(0);
                      }
                    }}
                    style={{ backgroundPosition: 'center ' + i * 50 + '%' }}
                  >
                    <span>{location}</span>
                    {city === i && <Check size={19} strokeWidth={3.5} />}
                  </button>
                ))}
              </div>
              <div className="od-actions">
                <div className="od-light" role="group" aria-label="Time of day">
                  {occasions.map(({ icon: Icon, name: period }) => (
                    <button
                      key={period}
                      aria-pressed={time === period}
                      title={period === 'Random' ? 'Random light each race' : period}
                      onClick={() => selectTime(period)}
                    >
                      <Icon />
                      {period}
                    </button>
                  ))}
                </div>
                <button className="od-primary" onClick={begin}>
                  Start race <ChevronsRight />
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="od-nav">
                {back}
                {credits}
                {exitFullscreen}
              </div>
              {temporary && (
                <p role="status">Progress will last for this tab only. Browser storage is unavailable.</p>
              )}
              {page === 'graphics' && (
                <div className="od-panel">
                  <h2>Graphics</h2>
                  <GraphicsControls graphics={graphics} changeGraphics={changeGraphics} />
                </div>
              )}
              {page === 'garage' && (
                <div className="od-panel">
                  <h2>Garage</h2>
                  <p>Finish races to earn 300–1,200 CR per event.</p>
                  {upgrades.map((id) => {
                    const level = profile.parts[id],
                      price = costs[level];
                    const { icon: Icon, label, stat } = partInfo[id];
                    return (
                      <div key={id} className="od-upgrade">
                        <Icon />
                        <div>
                          <strong>{label}</strong>
                          <div className="od-levels">
                            {costs.map((_, i) => (
                              <i key={i} data-filled={level > i} />
                            ))}
                          </div>
                          {stat(level)}
                          {price ? ' → ' + stat(level + 1) : ''}
                        </div>
                        <button
                          className="od-dark"
                          aria-label={'Upgrade ' + id}
                          disabled={!price || price > profile.credits}
                          onClick={() => save(buy(profile, id))}
                        >
                          {price ? price + ' CR' : 'Max'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
              {page === 'help' && (
                <div className="od-panel">
                  <h2>Controls</h2>
                  <Instructions />
                </div>
              )}
              {page === 'results' && result && (
                <div className="od-panel">
                  <h2>{result.place === 1 ? 'Victory' : 'Race complete'}</h2>
                  <p>
                    {cities[city]} · {name} · {event.light}
                  </p>
                  <div className="od-result">
                    <span>
                      <Trophy />
                      {result.place} / 6
                    </span>
                    <span>
                      <Timer />
                      {timeLabel(result.time)}
                    </span>
                    <span className="od-money">+{prizes[result.place - 1]} CR</span>
                  </div>
                  <p>{result.record ? 'New personal best' : 'Best ' + timeLabel(profile.best[name])}</p>
                  <ol className="od-order">
                    {result.order.map((driver, i) => (
                      <li key={driver} data-you={driver === 'You'}>
                        {i + 1}. {driver}
                      </li>
                    ))}
                  </ol>
                  <div className="od-row">
                    <button className="od-dark" onClick={() => setPage('garage')}>
                      <Wrench />
                      Garage
                    </button>
                    <button className="od-primary" onClick={begin}>
                      Race again <ChevronsRight />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
