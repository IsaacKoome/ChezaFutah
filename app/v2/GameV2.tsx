"use client";

import { Canvas } from "@react-three/fiber";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import GameScene from "./GameScene";
import { createInitialHud, type ControlState, type HudSnapshot, USER_ID } from "./types";

function formatClock(seconds: number) {
  const safe = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

export default function GameV2() {
  const [hud, setHud] = useState<HudSnapshot>(createInitialHud);
  const [muted, setMuted] = useState(false);
  const [quality, setQuality] = useState<"high" | "performance">("high");
  const [session, setSession] = useState(1);
  const controls = useRef<ControlState>({
    up: false,
    down: false,
    left: false,
    right: false,
    sprint: false,
    shoot: false,
  });
  const audioContext = useRef<AudioContext | null>(null);

  const ranked = useMemo(
    () => [...hud.players].sort((a, b) => b.goals - a.goals || a.conceded - b.conceded || b.saves - a.saves),
    [hud.players],
  );

  const playSfx = useCallback((event: "kick" | "save" | "goal" | "whistle") => {
    if (muted || typeof window === "undefined") return;
    const AudioContextClass = window.AudioContext;
    const context = audioContext.current ?? new AudioContextClass();
    audioContext.current = context;
    if (context.state === "suspended") void context.resume();

    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    const settings = {
      kick: [92, 0.085, "triangle"],
      save: [180, 0.12, "square"],
      goal: [420, 0.65, "sawtooth"],
      whistle: [1200, 0.28, "sine"],
    } as const;
    const [frequency, duration, wave] = settings[event];
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(frequency, now);
    if (event === "goal") oscillator.frequency.exponentialRampToValueAtTime(760, now + duration);
    if (event === "whistle") oscillator.frequency.setValueAtTime(1650, now + 0.12);
    gain.gain.setValueAtTime(event === "goal" ? 0.09 : 0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + duration);
  }, [muted]);

  useEffect(() => {
    const map: Record<string, keyof ControlState> = {
      ArrowUp: "up", w: "up", W: "up",
      ArrowDown: "down", s: "down", S: "down",
      ArrowLeft: "left", a: "left", A: "left",
      ArrowRight: "right", d: "right", D: "right",
      Shift: "sprint",
    };
    const down = (event: KeyboardEvent) => {
      if (map[event.key]) {
        event.preventDefault();
        controls.current[map[event.key]] = true;
      }
      if (event.code === "Space") {
        event.preventDefault();
        controls.current.shoot = true;
      }
    };
    const up = (event: KeyboardEvent) => {
      if (map[event.key]) controls.current[map[event.key]] = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  const hold = (control: keyof Pick<ControlState, "up" | "down" | "left" | "right" | "sprint">, value: boolean) => {
    controls.current[control] = value;
  };

  const restart = () => {
    setHud(createInitialHud());
    setSession((value) => value + 1);
  };

  const userIsKeeper = hud.keeperId === USER_ID;
  const userHasBall = hud.ballOwner === USER_ID;

  return (
    <main className="v2-shell">
      <div className="v2-stage">
        <Canvas
          key={session}
          shadows={quality === "high"}
          dpr={quality === "high" ? [1, 1.6] : [0.8, 1.1]}
          camera={{ position: [0, 9.5, 18], fov: 48, near: 0.1, far: 240 }}
          gl={{ antialias: quality === "high", powerPreference: "high-performance" }}
          fallback={<div className="v2-webgl-fallback">This device needs WebGL to play ChezaFutah V2.</div>}
        >
          <Suspense fallback={null}>
            <GameScene controls={controls} onHud={setHud} onEvent={playSfx} quality={quality} />
          </Suspense>
        </Canvas>

        <header className="v2-topbar">
          <div className="v2-brand">
            <span>CHEZA</span>FUTAH <sup>V2</sup>
          </div>
          <div className="v2-venue"><i /> KANJO GROUNDS · NAIROBI</div>
          <div className="v2-clock"><small>ROUND</small><strong>{formatClock(hud.timeLeft)}</strong></div>
        </header>

        <aside className="v2-scoreboard">
          <div className="v2-panel-title"><span>STANDINGS</span><small>G / GA</small></div>
          <ol>
            {ranked.map((player, index) => (
              <li key={player.id} className={player.id === USER_ID ? "is-user" : ""}>
                <span className="v2-rank">{index + 1}</span>
                <i style={{ background: player.color }} />
                <span>{player.name}</span>
                {player.id === hud.keeperId && <em>GK</em>}
                <b>{player.goals}</b>
                <small>{player.conceded}</small>
              </li>
            ))}
          </ol>
        </aside>

        <section className="v2-status">
          <small>{userIsKeeper ? "YOU ARE THE KEEPER" : userHasBall ? "BALL AT YOUR FEET" : "WIN THE BALL"}</small>
          <strong>{hud.message}</strong>
        </section>

        <div className="v2-feed">
          {hud.feed.slice(0, 3).map((item, index) => <span key={`${item}-${index}`}>{item}</span>)}
        </div>

        <nav className="v2-utility" aria-label="Game options">
          <button type="button" onClick={() => setMuted((value) => !value)} aria-label={muted ? "Turn sound on" : "Mute sound"}>{muted ? "SOUND OFF" : "SOUND ON"}</button>
          <button type="button" onClick={() => setQuality((value) => value === "high" ? "performance" : "high")}>{quality === "high" ? "HD" : "PERF"}</button>
          <Link href="/classic">CLASSIC</Link>
          <button type="button" onClick={restart}>RESTART</button>
        </nav>

        {hud.phase === "over" && (
          <div className="v2-final">
            <small>FULL TIME · KANJO GROUNDS</small>
            <h1>{ranked[0].id === USER_ID ? "YOU OWN THE STREET" : `${ranked[0].name} OWNS THE STREET`}</h1>
            <p>{ranked[0].goals} GOALS · {ranked[0].conceded} CONCEDED</p>
            <button type="button" onClick={restart}>PLAY AGAIN</button>
          </div>
        )}

        <section className="v2-mobile-controls" aria-label="Touch game controls">
          <div className="v2-stick">
            <button aria-label="Move up" onPointerDown={() => hold("up", true)} onPointerUp={() => hold("up", false)} onPointerCancel={() => hold("up", false)}>▲</button>
            <button aria-label="Move left" onPointerDown={() => hold("left", true)} onPointerUp={() => hold("left", false)} onPointerCancel={() => hold("left", false)}>◀</button>
            <span />
            <button aria-label="Move right" onPointerDown={() => hold("right", true)} onPointerUp={() => hold("right", false)} onPointerCancel={() => hold("right", false)}>▶</button>
            <button aria-label="Move down" onPointerDown={() => hold("down", true)} onPointerUp={() => hold("down", false)} onPointerCancel={() => hold("down", false)}>▼</button>
          </div>
          <button className="v2-sprint" type="button" onPointerDown={() => hold("sprint", true)} onPointerUp={() => hold("sprint", false)} onPointerCancel={() => hold("sprint", false)}>SPRINT</button>
          <button className="v2-shoot" type="button" onPointerDown={() => { controls.current.shoot = true; playSfx("kick"); }}>
            <small>{userIsKeeper ? "DISTRIBUTE" : userHasBall ? "POWER" : "TACKLE"}</small>
            <b>SHOOT</b>
          </button>
        </section>
      </div>
    </main>
  );
}
