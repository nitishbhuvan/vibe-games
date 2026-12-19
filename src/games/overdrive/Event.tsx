import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CircleGauge,
  Pause,
  Play,
  RotateCcw,
  Zap,
} from 'lucide-react';
import { ignoreShortcut } from '../../utils/keyboard';
import { usePlayViewport } from '../../utils/usePlayViewport';
import { laps, type Light, type Track } from './tracks.ts';
import { controls, Race, tank, timeLabel, type Input, type Parts } from './race.ts';
import { raceView } from './renderer.ts';
import type { ignition } from './sound.ts';

interface Props {
  track: Track;
  light: Light;
  parts: Parts;
  audio: RefObject<ReturnType<typeof ignition>>;
  muted: boolean;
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

function status(race: Race) {
  const { track, player } = race;
  const bend = track.at(player.distance + player.speed * 0.72).turn;
  return {
    speed: Math.round(player.speed * 3.6),
    time: race.time,
    rank: race.rank,
    lap: race.lap,
    warning: Math.abs(bend) * player.speed ** 2 > 51 ? Math.sign(bend) : 0,
    drivers: race.cars.map((car) => track.project(track.at(car.distance))),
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

export function MiniMap({ track, drivers }: { track: Track; drivers?: { x: number; y: number }[] }) {
  const start = track.project(track.at(0));
  const p = drivers?.[0] ?? start;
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

export function Instructions() {
  return (
    <div className="od-instructions">
      <p>
        Auto-acceleration is on. Steer early and brake into turns to drift. Drift through a bend or cross
        blue arrows to refill nitro.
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

export function Event({ track, light, muted, audio, parts, finish, quit, restart }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [hud, update] = useState<ReturnType<typeof status>>();
  const [paused, pause] = useState(false);
  const [error, fail] = useState(false);
  const input = useRef({ ...controls });
  const suspended = useRef(false);
  const silent = useRef(muted);
  const touch = useRef(new Map<number, keyof Input>());
  usePlayViewport(canvas, true);

  useEffect(() => {
    silent.current = muted;
  }, [muted]);
  useEffect(() => {
    const element = canvas.current!;
    const music = audio.current;
    const race = new Race(track, parts);
    const pointers = touch.current;
    let view: ReturnType<typeof raceView> | undefined;
    let frame = 0,
      prev = 0,
      lastHud = -1,
      pending = 0;
    const down = (e: KeyboardEvent) => {
      if (ignoreShortcut(e)) return;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (!e.repeat) pause((p) => !p);
        e.preventDefault();
      } else if (keys[e.code] && !suspended.current) {
        e.preventDefault();
        input.current[keys[e.code]] = true;
      }
    };
    const up = (e: KeyboardEvent) => {
      if (keys[e.code]) input.current[keys[e.code]] = false;
    };
    const suspend = () => pause(true);
    const lost = (e: Event) => {
      e.preventDefault();
      music?.silence();
      cancelAnimationFrame(frame);
      fail(true);
    };
    function run(now: number) {
      if (!view) {
        try {
          view = raceView(element, race, light);
          view.draw(0, false);
          prev = performance.now();
        } catch (err) {
          console.error('Unable to start Overdrive', err);
          fail(true);
          return;
        }
      }
      const dt = Math.max(0, Math.min((now - prev) / 1000, 0.12));
      prev = now;
      if (!suspended.current) {
        pending += dt;
        while (pending >= 1 / 120) {
          race.step(1 / 120, input.current);
          pending -= 1 / 120;
        }
        view.draw(dt, input.current.brake);
        music?.play(
          race.player.speed,
          race.time,
          race.drifting || !!race.impact,
          race.boosting,
          silent.current,
        );
        if (now - lastHud > 42 || lastHud < 0) {
          update(status(race));
          lastHud = now;
        }
        if (race.player.finished) {
          music?.silence();
          finish(race);
          return;
        }
      }
      frame = requestAnimationFrame(run);
    }
    element.focus({ preventScroll: true });
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', suspend);
    document.addEventListener('visibilitychange', suspend);
    element.addEventListener('webglcontextlost', lost);
    frame = requestAnimationFrame(run);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', suspend);
      document.removeEventListener('visibilitychange', suspend);
      element.removeEventListener('webglcontextlost', lost);
      pointers.clear();
      music?.silence();
      view?.dispose();
    };
  }, [track, light, parts, audio, finish]);
  useEffect(() => {
    suspended.current = paused;
    if (paused) {
      touch.current.clear();
      input.current = { ...controls };
      audio.current?.silence();
    } else canvas.current?.focus({ preventScroll: true });
  }, [paused, audio]);
  const pad = (name: keyof Input) => {
    const release = (id: number) => {
      touch.current.delete(id);
      input.current[name] = Array.from(touch.current.values()).includes(name);
    };
    return (
      <button
        className={'od-pad od-' + name}
        aria-label={name}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          touch.current.set(e.pointerId, name);
          input.current[name] = true;
        }}
        onLostPointerCapture={(e) => release(e.pointerId)}
        onPointerCancel={(e) => release(e.pointerId)}
        onPointerUp={(e) => release(e.pointerId)}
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
    <div className="od-race">
      <canvas ref={canvas} tabIndex={-1} aria-label={track.layout.city + ' race on ' + track.layout.name} />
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
            <Instructions />
            <div className="od-row">
              <button className="od-dark" onClick={quit}>
                <ArrowLeft />
                Quit
              </button>
              <button className="od-dark" onClick={restart}>
                <RotateCcw />
                Restart
              </button>
              <button className="od-primary" onClick={() => pause(false)}>
                <Play />
                Resume
              </button>
            </div>
          </div>
        </div>
      ) : hud ? (
        <div className="od-hud">
          <div className="od-standing">
            <strong>
              {hud.rank}
              <small> / 6</small>
            </strong>
            <b>
              Lap {hud.lap} / {laps}
            </b>
            <span>{timeLabel(Math.max(hud.time, 0))}</span>
          </div>
          <MiniMap track={track} drivers={hud.drivers} />
          <button aria-label="Pause" className="od-square od-dark od-pause" onClick={() => pause(true)}>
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
          <div className="od-dials" data-boost={hud.boost}>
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
