"use client";

import { Preload, useProgress } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ACESFilmicToneMapping, PCFSoftShadowMap } from "three";
import { createInitialHud, type ControlState, type HudSnapshot, USER_ID } from "../v2/types";
import SceneV3 from "./SceneV3";
import type { V3Quality } from "./types";

type SoundEvent = "kick" | "save" | "goal" | "whistle" | "tackle";

type AudioRig = {
  context: AudioContext;
  master: GainNode;
  crowdGain: GainNode;
  crowd: AudioBufferSourceNode;
  chant: OscillatorNode[];
};

function formatClock(seconds: number) {
  const safe = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

function LoadingTelemetry() {
  const { active, progress } = useProgress();
  if (!active) return null;
  return (
    <div className="v3-loader" role="status" aria-live="polite">
      <span>CALIBRATING PLAYER RIGS</span>
      <div><i style={{ width: `${progress}%` }} /></div>
      <b>{Math.round(progress)}%</b>
    </div>
  );
}
function makeCrowdBuffer(context: AudioContext) {
  const duration = 4;
  const buffer = context.createBuffer(1, context.sampleRate * duration, context.sampleRate);
  const data = buffer.getChannelData(0);
  let brown = 0;
  for (let index = 0; index < data.length; index += 1) {
    const white = Math.random() * 2 - 1;
    brown = (brown + 0.018 * white) / 1.018;
    data[index] = Math.max(-1, Math.min(1, brown * 3.4 + white * 0.08));
  }
  return buffer;
}

export default function GameV3() {
  const [hud, setHud] = useState<HudSnapshot>(createInitialHud);
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [quality, setQuality] = useState<V3Quality>("ultra");
  const [session, setSession] = useState(1);
  const controls = useRef<ControlState>({ up: false, down: false, left: false, right: false, sprint: false, shoot: false });
  const audioRig = useRef<AudioRig | null>(null);

  const ranked = useMemo(
    () => [...hud.players].sort((a, b) => b.goals - a.goals || a.conceded - b.conceded || b.saves - a.saves),
    [hud.players],
  );

  const ensureAudio = useCallback(() => {
    if (typeof window === "undefined") return null;
    if (audioRig.current) {
      if (audioRig.current.context.state === "suspended") void audioRig.current.context.resume();
      return audioRig.current;
    }

    const context = new window.AudioContext();
    const master = context.createGain();
    master.gain.value = muted ? 0 : 0.72;
    master.connect(context.destination);

    const crowd = context.createBufferSource();
    crowd.buffer = makeCrowdBuffer(context);
    crowd.loop = true;
    const crowdFilter = context.createBiquadFilter();
    crowdFilter.type = "bandpass";
    crowdFilter.frequency.value = 620;
    crowdFilter.Q.value = 0.46;
    const crowdGain = context.createGain();
    crowdGain.gain.value = 0.055;
    crowd.connect(crowdFilter).connect(crowdGain).connect(master);
    crowd.start();

    const chantGain = context.createGain();
    chantGain.gain.value = 0.008;
    chantGain.connect(master);
    const chant = [92, 138, 184].map((frequency, index) => {
      const oscillator = context.createOscillator();
      oscillator.type = index === 0 ? "sine" : "triangle";
      oscillator.frequency.value = frequency;
      oscillator.detune.value = index * 4 - 4;
      oscillator.connect(chantGain);
      oscillator.start();
      return oscillator;
    });

    audioRig.current = { context, master, crowdGain, crowd, chant };
    return audioRig.current;
  }, [muted]);

  const playSfx = useCallback((event: SoundEvent) => {
    if (muted) return;
    const rig = ensureAudio();
    if (!rig) return;
    const { context, master, crowdGain } = rig;
    const now = context.currentTime;
    const settings = {
      kick: { frequency: 78, end: 46, duration: 0.11, wave: "triangle" as OscillatorType, volume: 0.16 },
      tackle: { frequency: 122, end: 72, duration: 0.16, wave: "square" as OscillatorType, volume: 0.08 },
      save: { frequency: 164, end: 92, duration: 0.2, wave: "triangle" as OscillatorType, volume: 0.1 },
      goal: { frequency: 380, end: 820, duration: 0.82, wave: "sawtooth" as OscillatorType, volume: 0.075 },
      whistle: { frequency: 1680, end: 1920, duration: 0.36, wave: "sine" as OscillatorType, volume: 0.055 },
    } as const;
    const config = settings[event];
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const compressor = context.createDynamicsCompressor();
    oscillator.type = config.wave;
    oscillator.frequency.setValueAtTime(config.frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(config.end, now + config.duration);
    gain.gain.setValueAtTime(config.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + config.duration);
    oscillator.connect(gain).connect(compressor).connect(master);
    oscillator.start(now);
    oscillator.stop(now + config.duration);

    if (event === "goal") {
      crowdGain.gain.cancelScheduledValues(now);
      crowdGain.gain.setValueAtTime(crowdGain.gain.value, now);
      crowdGain.gain.linearRampToValueAtTime(0.22, now + 0.18);
      crowdGain.gain.exponentialRampToValueAtTime(0.055, now + 3.6);
    }
  }, [ensureAudio, muted]);

  useEffect(() => {
    if (audioRig.current) audioRig.current.master.gain.setTargetAtTime(muted ? 0 : 0.72, audioRig.current.context.currentTime, 0.04);
  }, [muted]);

  useEffect(() => () => {
    const rig = audioRig.current;
    if (!rig) return;
    rig.crowd.stop();
    rig.chant.forEach((oscillator) => oscillator.stop());
    void rig.context.close();
  }, []);

  const togglePause = useCallback(() => {
    setPaused((value) => {
      Object.assign(controls.current, {
        up: false,
        down: false,
        left: false,
        right: false,
        sprint: false,
        shoot: false,
      });
      return !value;
    });
  }, []);

  useEffect(() => {
    const map: Record<string, keyof ControlState> = {
      ArrowUp: "up", w: "up", W: "up",
      ArrowDown: "down", s: "down", S: "down",
      ArrowLeft: "left", a: "left", A: "left",
      ArrowRight: "right", d: "right", D: "right",
      Shift: "sprint",
    };
    const down = (event: KeyboardEvent) => {
      if (event.code === "Space") {
        event.preventDefault();
        if (!event.repeat) togglePause();
        return;
      }
      if (paused) return;
      if (map[event.key]) {
        event.preventDefault();
        controls.current[map[event.key]] = true;
      }
      if (event.key === "Enter") {
        event.preventDefault();
        if (!event.repeat) controls.current.shoot = true;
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
  }, [paused, togglePause]);

  const hold = (control: keyof Pick<ControlState, "up" | "down" | "left" | "right" | "sprint">, value: boolean) => {
    controls.current[control] = value;
  };

  const restart = () => {
    setHud(createInitialHud());
    setPaused(false);
    setSession((value) => value + 1);
  };

  const cycleQuality = () => setQuality((value) => value === "ultra" ? "balanced" : value === "balanced" ? "performance" : "ultra");
  const userIsKeeper = hud.keeperId === USER_ID;
  const userHasBall = hud.ballOwner === USER_ID;

  return (
    <main className="v2-shell v3-shell" onPointerDown={() => { void ensureAudio(); }}>
      <div className={`v2-stage v3-stage ${paused ? "is-paused" : ""}`}>
        <Canvas
          key={session}
          shadows={quality !== "performance"}
          dpr={quality === "ultra" ? [1, 1.75] : quality === "balanced" ? [0.9, 1.35] : [0.72, 1]}
          camera={{ position: [0, 9.5, 18], fov: 46, near: 0.1, far: 260 }}
          gl={{ antialias: quality !== "performance", powerPreference: "high-performance", toneMapping: ACESFilmicToneMapping, toneMappingExposure: 1.04 }}
          onCreated={({ gl }) => { gl.shadowMap.type = PCFSoftShadowMap; }}
          fallback={<div className="v2-webgl-fallback">This device needs WebGL to play ChezaFutah V3.</div>}
        >
          <Suspense fallback={null}>
            <SceneV3 controls={controls} onHud={setHud} onEvent={playSfx} quality={quality} paused={paused} />
            <Preload all />
          </Suspense>
        </Canvas>
        <LoadingTelemetry />

        <header className="v2-topbar v3-topbar">
          <div className="v2-brand"><span>CHEZA</span>FUTAH <sup>V3</sup></div>
          <div className="v2-venue"><i /> KANJO GROUNDS · NAIROBI</div>
          <div className="v3-tech"><span>MOCAP</span><span>FACIAL RIG</span><span>3D AUDIO</span></div>
          <div className="v2-clock"><small>ROUND</small><strong>{formatClock(hud.timeLeft)}</strong></div>
        </header>

        <aside className="v2-scoreboard v3-scoreboard">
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

        <section className={`v2-status v3-status ${userIsKeeper ? "is-keeper" : ""}`}>
          <small>{userIsKeeper ? "YOU ARE THE KEEPER" : userHasBall ? "BALL AT YOUR FEET" : "WIN THE BALL"}</small>
          <strong>{hud.message}</strong>
          {userIsKeeper && <span>GUARD WITH WASD / ARROWS · ENTER TO DISTRIBUTE</span>}
        </section>

        <div className="v3-key-guide" aria-label="Keyboard controls">
          <span>MOVE <b>WASD / ARROWS</b></span>
          <span>SPRINT <b>SHIFT</b></span>
          <span>SHOOT <b>ENTER</b></span>
          <span>PAUSE <b>SPACE</b></span>
        </div>

        <div className="v2-feed v3-feed">
          {hud.feed.slice(0, 3).map((item, index) => <span key={`${item}-${index}`}>{item}</span>)}
        </div>

        <nav className="v2-utility v3-utility" aria-label="Game options">
          <button type="button" onClick={() => setMuted((value) => !value)} aria-label={muted ? "Turn sound on" : "Mute sound"}>{muted ? "AUDIO OFF" : "STADIUM AUDIO"}</button>
          <button type="button" onClick={cycleQuality}>{quality.toUpperCase()}</button>
          <button type="button" onClick={togglePause} aria-pressed={paused}>{paused ? "RESUME" : "PAUSE"}</button>
          <Link href="/v2">V2</Link>
          <Link href="/classic">CLASSIC</Link>
          <button type="button" onClick={restart}>RESTART</button>
        </nav>

        {hud.phase === "over" && (
          <div className="v2-final v3-final">
            <small>FULL TIME · KANJO GROUNDS</small>
            <h1>{ranked[0].id === USER_ID ? "YOU OWN THE STREET" : `${ranked[0].name} OWNS THE STREET`}</h1>
            <p>{ranked[0].goals} GOALS · {ranked[0].conceded} CONCEDED · {ranked[0].saves} SAVES</p>
            <button type="button" onClick={restart}>PLAY AGAIN</button>
          </div>
        )}

        {paused && hud.phase !== "over" && (
          <div className="v3-pause" role="dialog" aria-modal="true" aria-label="Match paused">
            <small>MATCH PAUSED</small>
            <h2>TAKE A BREATH.</h2>
            <p><b>Space</b> resumes · <b>Enter</b> shoots · <b>WASD or arrows</b> move</p>
            <button type="button" onClick={togglePause}>RESUME MATCH</button>
          </div>
        )}

        <section className="v2-mobile-controls v3-mobile-controls" aria-label="Touch game controls">
          <div className="v2-stick">
            <button aria-label="Move up" onPointerDown={() => hold("up", true)} onPointerUp={() => hold("up", false)} onPointerCancel={() => hold("up", false)}>▲</button>
            <button aria-label="Move left" onPointerDown={() => hold("left", true)} onPointerUp={() => hold("left", false)} onPointerCancel={() => hold("left", false)}>◀</button>
            <span />
            <button aria-label="Move right" onPointerDown={() => hold("right", true)} onPointerUp={() => hold("right", false)} onPointerCancel={() => hold("right", false)}>▶</button>
            <button aria-label="Move down" onPointerDown={() => hold("down", true)} onPointerUp={() => hold("down", false)} onPointerCancel={() => hold("down", false)}>▼</button>
          </div>
          <button className="v2-sprint" type="button" onPointerDown={() => hold("sprint", true)} onPointerUp={() => hold("sprint", false)} onPointerCancel={() => hold("sprint", false)}>SPRINT</button>
          <button className="v2-shoot" type="button" onPointerDown={() => { controls.current.shoot = true; playSfx(userHasBall ? "kick" : "tackle"); }}>
            <small>{userIsKeeper ? "DISTRIBUTE" : userHasBall ? "POWER" : "TACKLE"}</small>
            <b>SHOOT</b>
          </button>
        </section>
      </div>
    </main>
  );
}
