import { useEffect, useRef, useState } from "react";
import type { GameComponentProps } from "../types";
import { start, type Mode } from "./engine";
import { fleet } from "./art";
import "./style.css";
export default function DeepSignal({
  isMuted,
  onGameOver,
}: GameComponentProps) {
  const host = useRef<HTMLDivElement>(null),
    game = useRef<ReturnType<typeof start> | null>(null);
  const [mode, setMode] = useState<Mode>("hangar"),
    [id, select] = useState(0),
    [inside, view] = useState(false),
    [music, soundtrack] = useState(false),
    [sfx, pings] = useState(false);
  const [[depth, range, angle, dy, dock], hud] = useState([120, 0, 0, 0, 0]);
  const [error, fail] = useState(false);
  const complete = useRef(onGameOver);
  useEffect(() => {
    complete.current = onGameOver;
  }, [onGameOver]);
  useEffect(() => {
    let run: ReturnType<typeof start>;
    try {
      run = start(
        host.current!,
        (...args) => hud(args),
        () => {
          setMode("rescued");
          complete.current?.(1000);
        },
      );
    } catch (e) {
      console.error(e);
      fail(true);
      return;
    }
    game.current = run;
    const s = run.state;
    function down(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (
        e.code === "Escape" &&
        !e.repeat &&
        ["dive", "paused"].includes(s.mode)
      ) {
        setMode(s.mode === "dive" ? "paused" : "dive");
        return;
      }
      if (s.mode !== "dive") return;
      if (e.code === "KeyC" && !e.repeat) view((v) => !v);
      if (
        [
          "KeyW",
          "KeyS",
          "KeyA",
          "KeyD",
          "KeyQ",
          "KeyE",
          "ShiftLeft",
          "Space",
          "ArrowUp",
          "ArrowDown",
          "ArrowLeft",
          "ArrowRight",
        ].includes(e.code)
      ) {
        e.preventDefault();
        s.keys.add(e.code);
      }
    }
    function up(e: KeyboardEvent) {
      s.keys.delete(e.code);
    }
    function blur() {
      s.keys.clear();
      s.drag = false;
      if (s.mode === "dive") setMode("paused");
    }
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      run.dispose();
    };
  }, []);
  useEffect(() => {
    const s = game.current?.state;
    if (s) {
      Object.assign(s, { id, mode, inside, music, sfx, muted: !!isMuted });
      if (mode !== "dive") {
        s.keys.clear();
        s.drag = false;
      }
    }
  }, [id, mode, inside, music, sfx, isMuted]);
  const point = useRef([0, 0]);
  const live = mode === "dive";
  function button(key: string, label: string) {
    return (
      <button
        key={key}
        aria-label={key}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          game.current?.state.keys.add(key);
        }}
        onLostPointerCapture={() => game.current?.state.keys.delete(key)}
      >
        {label}
      </button>
    );
  }
  return (
    <div className="deep">
      <div
        className="sea"
        ref={host}
        onPointerDown={(e) => {
          if (!live) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          point.current = [e.clientX, e.clientY];
          game.current!.state.drag = true;
        }}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const s = game.current!.state;
          s.look = (point.current[0] - e.clientX) * 0.009;
          s.pitch = Math.max(
            -1,
            Math.min(1, (point.current[1] - e.clientY) * 0.008),
          );
        }}
        onLostPointerCapture={() => {
          game.current!.state.drag = false;
        }}
      />
      {error ? (
        <div className="brief">
          Deep Signal requires WebGL 2. Enable hardware acceleration to dive.
        </div>
      ) : (
        <>
          {live && inside && (
            <div className="port">
              <b>− ＋ −</b>
            </div>
          )}
          <div className="bar">
            {live ? (
              <button onClick={() => setMode("paused")}>Ⅱ Pause</button>
            ) : (
              <strong>◈ DEEP SIGNAL</strong>
            )}
            <div>
              <button
                aria-pressed={music}
                onClick={() => {
                  game.current?.enable();
                  soundtrack(!music);
                }}
              >
                Music {music ? "on" : "off"}
              </button>
              <button
                aria-pressed={sfx}
                onClick={() => {
                  game.current?.enable();
                  pings(!sfx);
                }}
              >
                SFX {sfx ? "on" : "off"}
              </button>
            </div>
          </div>
          {live ? (
            <>
              <div className="nav">
                {dock > 0 ? (
                  "Docking " + Math.min(100, Math.floor(dock * 50)) + "%"
                ) : (
                  <>
                    <span style={{ transform: "rotate(" + angle + "rad)" }}>
                      ↑
                    </span>{" "}
                    {range} m {dy > 2 ? "Rise" : dy < -2 ? "Dive" : "Level"}
                  </>
                )}
              </div>
              <div className="readout">{depth} m deep</div>
              <div className="helm">
                <div>
                  {button("KeyA", "↶")}
                  {button("KeyW", "▲")}
                  {button("KeyD", "↷")}
                  {button("KeyS", "▼")}
                </div>
                <button onClick={() => view(!inside)}>
                  {inside ? "Chase" : "Cockpit"} · C
                </button>
                <div>
                  {button("KeyE", "Rise")}
                  {button("KeyQ", "Dive")}
                </div>
              </div>
            </>
          ) : (
            <div className="brief">
              <small>
                {mode === "rescued"
                  ? "POD CONNECTED"
                  : mode === "paused"
                    ? "DIVE PAUSED"
                    : "RESCUE  /  01"}
              </small>
              <h2>
                {mode === "rescued"
                  ? "Eli is safe"
                  : mode === "paused"
                    ? "Holding position"
                    : "Deep Signal"}
              </h2>
              <p>
                {mode === "rescued"
                  ? "Life support restored. Rescue complete."
                  : mode === "paused"
                    ? "Follow the arrow. Hold within 5 m of the pod for two seconds."
                    : "Find Eli Vale’s emergency pod in the caves below."}
              </p>
              {mode === "hangar" && (
                <div className="choices">
                  {fleet.map(([name, color, desc], i) => (
                    <button
                      key={name}
                      aria-pressed={i === id}
                      onClick={() => select(i)}
                    >
                      <b style={{ color }}>● </b>
                      {name}
                      <em>{desc}</em>
                    </button>
                  ))}
                </div>
              )}
              <button
                className="launch"
                onClick={() => {
                  if (mode === "rescued") {
                    game.current?.reset();
                    setMode("hangar");
                  } else setMode("dive");
                }}
              >
                {mode === "rescued"
                  ? "Choose another sub"
                  : mode === "paused"
                    ? "Resume dive"
                    : "Launch " + fleet[id][0]}
                →
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
