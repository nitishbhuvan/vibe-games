import { useEffect, useRef, useState, type RefObject } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, CircleGauge, Pause, Play, RotateCcw, Zap } from 'lucide-react';
import { ignoreShortcut } from '../../utils/keyboard';
import { usePlayViewport } from '../../utils/usePlayViewport';
import { laps, type Light, type Track } from './tracks.ts';
import { controls, Race, tank, timeLabel, type Input, type Parts } from './race.ts';
import { raceView as performanceView } from './performance/renderer.ts';
import type { raceView } from './renderer.ts';
import { GraphicsControls } from './GraphicsControls.tsx';
import type { Graphics, Quality } from './graphics.ts';
import type { ignition } from './sound.ts';

interface Props {
  track: Track;
  light: Light;
  parts: Parts;
  graphics: Graphics;
  changeGraphics: (next: Graphics) => void;
  best?: number;
  audio: RefObject<ReturnType<typeof ignition>>;
  muted: boolean;
  unlimitedNitro?: boolean;
  finish: (race: Race) => void;
  restart: () => void;
  quit: () => void;
}

const keys: Record<string, keyof Input> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowDown: 'brake',
  KeyS: 'brake',
  Space: 'nitro',
  ShiftLeft: 'nitro',
  ShiftRight: 'nitro',
};

function status(race: Race, lapStart: number, fps: number, classic: boolean) {
  const { track, player } = race;
  const here = classic ? null : track.at(player.distance);
  const bend = track.at(player.distance + player.speed * 0.72).turn;
  return {
    speed: Math.round(player.speed * 3.6),
    fps,
    distance: player.distance,
    time: race.time,
    split: Math.max(0, race.time - lapStart),
    heading: here ? (Math.atan2(here.rz, here.rx) * 180) / Math.PI : undefined,
    rank: race.rank,
    lap: race.lap,
    warning: Math.abs(bend) * player.speed ** 2 > 51 ? Math.sign(bend) : 0,
    drivers: race.cars.map((car) => {
      const point = track.at(car.distance);
      if (classic) return track.project(point);
      // Exaggerate lane separation just enough to see side-by-side rivals.
      return track.project({
        ...point,
        x: point.x + point.rx * car.lane * 1.5,
        z: point.z + point.rz * car.lane * 1.5,
      });
    }),
    nitro: race.nitro / tank(race.parts.nitro),
    boost: race.boosting,
    message: race.impact
      ? 'Barrier hit'
      : race.pickup
        ? 'Nitro refill'
        : race.drifting
          ? 'Drift'
          : race.boosting
            ? 'Nitro'
            : '',
  };
}

export function MiniMap({
  track,
  drivers,
  heading,
  distance = 0,
}: {
  track: Track;
  drivers?: { x: number; y: number }[];
  heading?: number;
  distance?: number;
}) {
  const start = track.project(track.at(0));
  const p = drivers?.[0] ?? start;
  if (drivers && heading !== undefined)
    return (
      <svg className="od-map" viewBox="-78 -78 156 156" role="img" aria-label="Race positions">
        <g
          transform={`translate(0 24) rotate(${-heading}) translate(${-p.x * 3.4} ${-p.y * 3.4}) scale(3.4)`}
        >
          <polygon
            points={track.line}
            fill="none"
            stroke="#06101c"
            strokeWidth="3.8"
            strokeLinejoin="round"
          />
          <polygon
            points={track.line}
            fill="none"
            stroke="#f8faff"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <polygon
            points={track.line}
            fill="none"
            stroke="#32f4f7"
            strokeWidth="2.3"
            strokeLinejoin="round"
            pathLength={track.length}
            strokeDashoffset={-distance}
            strokeDasharray={`125 ${track.length - 125}`}
          />
          <circle cx={p.x} cy={p.y} r="5" fill="#13ecff55" />
          <path d={`M${start.x - 4} ${start.y}h8`} stroke="#ff852d" strokeWidth="1.6" />
          {track.pads.map(({ d }) => {
            const pad = track.project(track.at(d));
            return (
              <circle
                key={d}
                cx={pad.x}
                cy={pad.y}
                r="1.7"
                fill="#17edff"
                stroke="#072244"
                strokeWidth=".55"
              />
            );
          })}
          {drivers.slice(1).map((op, i) => (
            <circle key={i} r="1.94" cx={op.x} cy={op.y} fill="white" stroke="#0b121c" strokeWidth=".9" />
          ))}
        </g>
        <text
          transform={`rotate(${-heading}) translate(0 -65) rotate(${heading})`}
          fill="white"
          stroke="#121926"
          strokeWidth="2.5"
          paintOrder="stroke"
          textAnchor="middle"
          fontSize="11"
          fontWeight="800"
          dy=".35em"
        >
          N
        </text>
        <path
          transform="translate(0 24)"
          d="M0 -10 8 8 0 5 -8 8Z"
          fill="#1fe8ff"
          stroke="#071326"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>
    );
  return (
    <svg className="od-map" viewBox="-3 -4 154 104" aria-label="Circuit map" role="img">
      <polygon points={track.line} fill="none" stroke="#080e1c" strokeWidth="8" strokeLinejoin="round" />
      <polygon points={track.line} fill="none" stroke="white" strokeWidth="4.5" strokeLinejoin="round" />
      {drivers?.slice(1).map((op, i) => (
        <circle key={i} r="4" cx={op.x} cy={op.y} fill="#75eaff" stroke="#101726" strokeWidth="1.7" />
      ))}
      <circle r="6.5" cx={p.x} cy={p.y} fill="#ff5316" stroke="white" strokeWidth="2" />
    </svg>
  );
}

// The outer scale reads actual km/h. The inner arc tracks the installed nitro tank.
const ticks = Array.from({ length: 36 }, (_, i) => {
  const angle = ((-139 + i * 6.8) * Math.PI) / 180;
  const x = Math.sin(angle),
    y = -Math.cos(angle);
  const major = i % 5 === 0;
  return (
    <g key={i}>
      <line
        x1={x * 92}
        y1={y * 92}
        x2={x * (major ? 83 : 88)}
        y2={y * (major ? 83 : 88)}
        stroke="currentColor"
        strokeWidth={major ? 1.7 : 1}
      />
      {major && i < 35 && (
        <text x={x * 72} y={y * 72 + 3.5} textAnchor="middle" fill="currentColor">
          {10 * i}
        </text>
      )}
    </g>
  );
});

function Speedometer({ hud }: { hud: ReturnType<typeof status> }) {
  const leading = '0'.repeat(Math.max(0, 3 - String(hud.speed).length));
  return (
    <div className="od-dials" data-boost={hud.boost}>
      <svg viewBox="-100 -100 200 200" aria-hidden="true">
        <g transform="rotate(131)" fill="none">
          <circle r="94" stroke="#fff6" strokeWidth="2" pathLength="360" strokeDasharray="238 360" />
          <circle
            r="94"
            stroke="white"
            strokeWidth="3"
            pathLength="360"
            strokeDasharray={`${hud.speed * 0.68} 360`}
          />
          <circle
            r="94"
            stroke="#ff3658"
            strokeWidth="3.5"
            pathLength="360"
            strokeDasharray="55 360"
            transform="rotate(183)"
          />
        </g>
        {ticks}
        <path d="M-2 -97H2L.8 -58H-.8Z" fill="#fff" transform={`rotate(${-139 + hud.speed * 0.68})`} />
        <g transform="translate(0 -9) rotate(135)" fill="none" strokeWidth="5">
          <circle r="25" stroke="#fff4" pathLength="100" strokeDasharray="75 100" />
          <circle r="25" stroke="#46efff" pathLength="100" strokeDasharray={`${hud.nitro * 75} 100`} />
        </g>
        <Zap x="-11" y="-20" width="22" height="22" fill="#6ef3ff" stroke="none" />
      </svg>
      <div className="od-speed">
        <span>km/h</span>
        <strong>
          <i>{leading}</i>
          {hud.speed}
        </strong>
      </div>
      <meter className="od-fuel" aria-label="Nitro" value={hud.nitro} />
    </div>
  );
}

export function Instructions() {
  return (
    <div className="od-instructions">
      <p>
        Auto-acceleration is on. Steer early and brake into turns to drift. Drift through a bend or cross blue
        arrows to refill nitro.
      </p>
      <div>
        <span>Steer</span>
        <kbd>A / D</kbd>
        <kbd>← / →</kbd>
      </div>
      <div>
        <span>Brake or drift</span>
        <kbd>S / ↓</kbd>
      </div>
      <div>
        <span>Nitro</span>
        <kbd>Shift</kbd>
        <kbd>Space</kbd>
      </div>
      <div>
        <span>Pause</span>
        <kbd>Esc / P</kbd>
      </div>
      <p>On touch screens, hold the arrows to steer. Use your other thumb for brake or nitro.</p>
    </div>
  );
}

export function Event({
  track,
  light,
  muted,
  unlimitedNitro,
  audio,
  parts,
  best,
  finish,
  quit,
  restart,
  graphics,
  changeGraphics,
}: Props) {
  const raceRef = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [hud, update] = useState<ReturnType<typeof status>>();
  // Hold the existing frame behind the pause panel until the final choice is
  // known. WebGL antialiasing is fixed when a canvas context is first created.
  const [frozen, setFrozen] = useState<Quality | null>(null);
  const paused = frozen !== null;
  const quality = frozen ?? graphics.quality;
  const classic = quality === 'Performance';
  const session = useRef<{ race: Race; lapStart: number; pending: number } | null>(null);
  const [error, fail] = useState(false);
  const input = useRef({ ...controls });
  const suspended = useRef(false);
  const silent = useRef(muted);
  const infiniteNitro = useRef(!!unlimitedNitro);
  const touch = useRef(new Map<number, keyof Input>());
  usePlayViewport(canvas, true);

  useEffect(() => {
    const container = raceRef.current;
    if (!container) return;
    // Consume touchstart on holdable controls and canvas to suppress OS long-press vibration.
    const stopHold = (e: globalThis.TouchEvent) => {
      const target = e.target as Element | null;
      if (target?.closest('.od-pads, canvas')) e.preventDefault();
    };
    container.addEventListener('touchstart', stopHold, { passive: false });
    return () => container.removeEventListener('touchstart', stopHold);
  }, []);
  useEffect(() => {
    silent.current = muted;
  }, [muted]);
  useEffect(() => {
    infiniteNitro.current = !!unlimitedNitro;
    if (unlimitedNitro && session.current) {
      const { race } = session.current;
      race.unlimitedNitro = true;
      race.nitro = tank(race.parts.nitro);
    }
  }, [unlimitedNitro]);
  useEffect(() => {
    const element = canvas.current!;
    const music = audio.current;
    // The parent keys each new event. Changing graphics replaces only its view.
    const state = (session.current ??= {
      race: new Race(track, parts, undefined, infiniteNitro.current),
      lapStart: 0,
      pending: 0,
    });
    const { race } = state;
    const pointers = touch.current;
    let view: ReturnType<typeof performanceView> | ReturnType<typeof raceView> | undefined;
    let enhancedView: typeof raceView;
    let disposed = false;
    let frames = 0,
      seconds = 0,
      fps = 0;
    let frame = 0,
      prev = 0,
      lastHud = -1;
    const down = (e: KeyboardEvent) => {
      if (ignoreShortcut(e)) return;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (!e.repeat) setFrozen((current) => (current ? null : quality));
        e.preventDefault();
      } else if (keys[e.code] && !suspended.current) {
        e.preventDefault();
        input.current[keys[e.code]] = true;
      }
    };
    const up = (e: KeyboardEvent) => {
      if (keys[e.code]) input.current[keys[e.code]] = false;
    };
    const suspend = () => setFrozen(quality);
    const lost = (e: Event) => {
      e.preventDefault();
      music?.silence();
      cancelAnimationFrame(frame);
      fail(true);
    };
    function run(now: number) {
      if (!view) {
        try {
          view =
            quality === 'Performance'
              ? performanceView(element, race, light)
              : enhancedView(element, race, light, quality);
          // Leave shader compilation and scene setup out of the FPS sample and race clock.
          view.draw(0, false);
          update(status(race, state.lapStart, 0, classic));
          lastHud = now;
        } catch (err) {
          console.error('Unable to start Overdrive', err);
          fail(true);
          return;
        }
      } else if (!suspended.current) {
        const elapsed = prev ? Math.max(0, (now - prev) / 1000) : 0;
        prev = now;
        state.pending += Math.min(elapsed, 0.12);
        while (state.pending >= 1 / 120) {
          const lap = race.lap;
          race.step(1 / 120, input.current);
          if (race.lap !== lap) state.lapStart = race.time;
          state.pending -= 1 / 120;
        }
        if (classic && elapsed > 0) {
          // Measure display intervals independently of the deployed renderer's capped timestep.
          frames++;
          seconds += elapsed;
          if (seconds >= 0.75) {
            fps = Math.round(frames / seconds);
            frames = seconds = 0;
          }
        }
        view.draw(classic ? Math.min(elapsed, 0.12) : elapsed, input.current.brake);
        music?.play(
          race.player.speed,
          race.time,
          race.drifting || !!race.impact,
          race.boosting,
          silent.current,
        );
        if (now - lastHud > 42 || lastHud < 0) {
          update(status(race, state.lapStart, 'fps' in view ? view.fps : fps, classic));
          lastHud = now;
        }
        if (race.player.finished) {
          music?.silence();
          finish(race);
          return;
        }
      } else prev = 0;
      frame = requestAnimationFrame(run);
    }
    element.focus({ preventScroll: true });
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', suspend);
    document.addEventListener('visibilitychange', suspend);
    element.addEventListener('webglcontextlost', lost);
    // Keep the newer models, reflection passes and shaders out of the Performance download.
    if (classic) frame = requestAnimationFrame(run);
    else {
      import('./renderer.ts').then(
        (module) => {
          if (disposed) return;
          enhancedView = module.raceView;
          frame = requestAnimationFrame(run);
        },
        (error) => {
          if (disposed) return;
          console.error('Unable to load Overdrive graphics', error);
          fail(true);
        },
      );
    }
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', suspend);
      document.removeEventListener('visibilitychange', suspend);
      element.removeEventListener('webglcontextlost', lost);
      pointers.clear();
      music?.silence();
      view?.dispose();
      if (classic && view && !element.isConnected)
        element.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, [track, light, parts, audio, finish, quality, classic]);
  useEffect(() => {
    suspended.current = paused;
    if (paused) {
      touch.current.clear();
      input.current = { ...controls };
      audio.current?.silence();
    } else canvas.current?.focus({ preventScroll: true });
  }, [paused, audio]);
  const pad = (name: keyof Input) => {
    const release = (e: React.PointerEvent<HTMLButtonElement>) => {
      touch.current.delete(e.pointerId);
      const held = Array.from(touch.current.values()).includes(name);
      input.current[name] = held;
      if (!held) delete e.currentTarget.dataset.active;
    };
    return (
      <button
        className={'od-pad od-' + name}
        aria-label={name}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          e.currentTarget.dataset.active = 'true';
          touch.current.set(e.pointerId, name);
          input.current[name] = true;
        }}
        onLostPointerCapture={release}
        onPointerCancel={release}
        onPointerUp={release}
      >
        {name === 'left' ? (
          <ChevronLeft />
        ) : name === 'right' ? (
          <ChevronRight />
        ) : name === 'nitro' ? (
          <>
            <Zap />
            Nitro
          </>
        ) : (
          <>
            <CircleGauge />
            Brake
          </>
        )}
      </button>
    );
  };
  return (
    <div ref={raceRef} className="od-race">
      <canvas
        key={quality}
        ref={canvas}
        tabIndex={-1}
        aria-label={track.layout.city + ' race on ' + track.layout.name}
      />
      {error ? (
        <div className="od-overlay" role="alert">
          <h2>Graphics unavailable</h2>
          <p>This race needs WebGL 2. Enable hardware acceleration or try a different browser.</p>
          <button className="od-dark" onClick={quit}>
            Race setup
          </button>
        </div>
      ) : paused ? (
        <div className="od-overlay">
          <div className="od-panel">
            <h2>Paused</h2>
            <GraphicsControls graphics={graphics} changeGraphics={changeGraphics} />
            <details className="od-pause-help">
              <summary>Controls</summary>
              <Instructions />
            </details>
            <div className="od-row">
              <button className="od-dark" onClick={quit}>
                <ArrowLeft />
                Quit
              </button>
              <button className="od-dark" onClick={restart}>
                <RotateCcw />
                Restart
              </button>
              <button className="od-primary" onClick={() => setFrozen(null)}>
                <Play />
                Resume
              </button>
            </div>
          </div>
        </div>
      ) : hud ? (
        <div className={classic ? 'od-classic-hud' : 'od-hud'}>
          {classic ? (
            <div className="od-classic-standing">
              <strong>
                {hud.rank}
                <small> / 6</small>
              </strong>
              <b>
                Lap {hud.lap} / {laps}
              </b>
              <span>{timeLabel(Math.max(hud.time, 0))}</span>
              {graphics.showFps && <span>FPS {hud.fps || '--'}</span>}
            </div>
          ) : (
            <>
              <div className="od-standing">
                <div className="od-readout">
                  <strong>
                    {hud.lap}/{laps}
                  </strong>{' '}
                  Laps
                </div>
                <div className="od-times">
                  <span>
                    Time <b>{timeLabel(Math.max(hud.time, 0))}</b>
                  </span>
                  <span>
                    Lap <b>{timeLabel(hud.split)}</b>
                  </span>
                  <span>
                    Best race <b>{best ? timeLabel(best) : '--:--.--'}</b>
                  </span>
                  {graphics.showFps && (
                    <span>
                      FPS <b>{hud.fps || '--'}</b>
                    </span>
                  )}
                </div>
              </div>
              <div className="od-readout od-place">
                Position{' '}
                <strong>
                  {hud.rank}/{hud.drivers.length}
                </strong>
              </div>
            </>
          )}
          <MiniMap track={track} drivers={hud.drivers} heading={hud.heading} distance={hud.distance} />
          <button
            aria-label="Pause"
            className={classic ? 'od-square od-dark od-classic-pause' : 'od-square od-dark od-pause'}
            onClick={() => setFrozen(quality)}
          >
            <Pause fill="currentColor" />
          </button>
          {hud.time < 0.72 ? (
            <div className="od-count">
              <strong>{hud.time < 0 ? Math.ceil(-hud.time) : 'Go!'}</strong>
              {hud.time < 0 && (
                <span>
                  Auto-accelerate on<b>← → Steer · ↓ Brake · Space Nitro</b>
                </span>
              )}
            </div>
          ) : (
            hud.message && <div className="od-callout">{hud.message}</div>
          )}
          {hud.warning !== 0 && (
            <div className="od-turn" aria-label={hud.warning > 0 ? 'Sharp right' : 'Sharp left'}>
              {hud.warning > 0 ? (
                <>
                  <ChevronRight />
                  <ChevronRight />
                </>
              ) : (
                <>
                  <ChevronLeft />
                  <ChevronLeft />
                </>
              )}
            </div>
          )}
          {classic ? (
            <div className="od-classic-dials" data-boost={hud.boost}>
              <div>
                <strong>{hud.speed}</strong> km/h
              </div>
              <div className="od-meter">
                <Zap fill="currentColor" />
                <i>
                  <b style={{ transform: 'scaleX(' + hud.nitro + ')' }} />
                </i>
              </div>
            </div>
          ) : (
            <Speedometer hud={hud} />
          )}
          <div className="od-pads">
            <div>
              {pad('left')}
              {pad('right')}
            </div>
            <div>
              {pad('brake')}
              {pad('nitro')}
            </div>
          </div>
        </div>
      ) : (
        <div className="od-overlay">Preparing {track.layout.name}…</div>
      )}
    </div>
  );
}
