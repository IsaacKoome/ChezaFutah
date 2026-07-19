"use client";

/* eslint-disable react-hooks/immutability -- the real-time physics simulation intentionally mutates state held exclusively in a ref */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Phase = "kickoff" | "play" | "over";

type Player = {
  id: string;
  name: string;
  color: string;
  goals: number;
  conceded: number;
  saves: number;
  x: number;
  y: number;
};

type Game = {
  players: Player[];
  keeperId: string;
  phase: Phase;
  phaseTime: number;
  timeLeft: number;
  ball: { x: number; y: number; vx: number; vy: number; owner: string | null; lastTouch: string };
  message: string;
  feed: string[];
};

const USER_ID = "wewe";
const MATCH_SECONDS = 120;
const GOAL_LEFT = 37;
const GOAL_RIGHT = 63;

const roster = [
  ["wewe", "WEWE", "#ffdf37"],
  ["kamau", "KAMAU", "#ff6542"],
  ["akinyi", "AKINYI", "#36c7ff"],
  ["otieno", "OTIENO", "#c980ff"],
  ["wambui", "WAMBUI", "#ff87bc"],
  ["kiptoo", "KIPTOO", "#70e387"],
  ["omondi", "OMONDI", "#ff9f31"],
] as const;

const starts = [
  [50, 73],
  [50, 8],
  [24, 48],
  [77, 52],
  [34, 66],
  [66, 68],
  [52, 48],
];

function makeGame(): Game {
  const players = roster.map(([id, name, color], index) => ({
    id,
    name,
    color,
    goals: 0,
    conceded: 0,
    saves: 0,
    x: starts[index][0],
    y: starts[index][1],
  }));

  return {
    players,
    keeperId: "kamau",
    phase: "kickoff",
    phaseTime: 0,
    timeLeft: MATCH_SECONDS,
    ball: { x: 50, y: 13, vx: 0, vy: 0, owner: "kamau", lastTouch: "kamau" },
    message: "Kamau anaanza — tafuta nafasi!",
    feed: ["MECHI IMEANZA"],
  };
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function moveToward(player: Player, x: number, y: number, speed: number, dt: number) {
  const dx = x - player.x;
  const dy = y - player.y;
  const distance = Math.hypot(dx, dy) || 1;
  player.x += (dx / distance) * speed * dt;
  player.y += (dy / distance) * speed * dt;
}

export default function Home() {
  const [game, setGame] = useState<Game>(makeGame);
  const gameRef = useRef<Game>(game);
  const input = useRef({ up: false, down: false, left: false, right: false, shoot: false, aimX: 0, aimY: -1 });
  const lastFrame = useRef(0);
  const renderClock = useRef(0);

  const publish = useCallback(() => {
    const current = gameRef.current;
    setGame({
      ...current,
      players: current.players.map((player) => ({ ...player })),
      ball: { ...current.ball },
      feed: [...current.feed],
    });
  }, []);

  const scoreGoal = useCallback((state: Game, scorerId: string) => {
    const scorer = state.players.find((player) => player.id === scorerId);
    const oldKeeper = state.players.find((player) => player.id === state.keeperId);
    if (!scorer || !oldKeeper || scorer.id === oldKeeper.id) return;

    scorer.goals += 1;
    oldKeeper.conceded += 1;
    oldKeeper.x = 30 + Math.random() * 40;
    oldKeeper.y = 62 + Math.random() * 14;
    scorer.x = 50;
    scorer.y = 8;
    state.keeperId = scorer.id;
    state.phase = "kickoff";
    state.phaseTime = 0;
    state.ball = { x: 50, y: 13, vx: 0, vy: 0, owner: scorer.id, lastTouch: scorer.id };
    state.message = scorer.id === USER_ID
      ? "GOOOAL! Sasa linda lango lako."
      : `${scorer.name} amefunga — sasa ni keeper!`;
    state.feed = [`⚽ ${scorer.name}  •  ${oldKeeper.name} ametoka langoni`, ...state.feed].slice(0, 3);
  }, []);

  const kickBall = useCallback((state: Game, owner: Player, ai = false) => {
    if (state.ball.owner !== owner.id) return;

    const isKeeper = owner.id === state.keeperId;
    let targetX: number;
    let targetY: number;

    if (isKeeper) {
      targetX = ai ? 16 + Math.random() * 68 : clamp(owner.x + input.current.aimX * 34, 10, 90);
      targetY = 72 + Math.random() * 17;
    } else {
      targetX = 45 + Math.random() * 10;
      targetY = -5;
    }

    const dx = targetX - state.ball.x;
    const dy = targetY - state.ball.y;
    const length = Math.hypot(dx, dy) || 1;
    const power = isKeeper ? 45 : 58;
    state.ball.owner = null;
    state.ball.lastTouch = owner.id;
    state.ball.vx = (dx / length) * power;
    state.ball.vy = (dy / length) * power;
    state.phase = "play";
    state.phaseTime = 0;
    state.message = isKeeper ? "MPIRA UKO WAZI — chukua!" : "SHUTI!";
  }, []);

  const step = useCallback((dt: number) => {
    const state = gameRef.current;
    if (state.phase === "over") return;

    state.phaseTime += dt;
    state.timeLeft = Math.max(0, state.timeLeft - dt);
    if (state.timeLeft <= 0) {
      state.phase = "over";
      state.ball.owner = null;
      state.ball.vx = 0;
      state.ball.vy = 0;
      state.message = "FILIMBI YA MWISHO!";
      publish();
      return;
    }

    const keeper = state.players.find((player) => player.id === state.keeperId)!;
    const user = state.players.find((player) => player.id === USER_ID)!;

    if (state.phase === "kickoff") {
      state.ball.x = keeper.x;
      state.ball.y = keeper.y + 5;
      if (keeper.id !== USER_ID && state.phaseTime > 1.15) kickBall(state, keeper, true);
      if (keeper.id === USER_ID && input.current.shoot) kickBall(state, keeper);
      input.current.shoot = false;
      return;
    }

    const moveX = Number(input.current.right) - Number(input.current.left);
    const moveY = Number(input.current.down) - Number(input.current.up);
    if (moveX || moveY) {
      const length = Math.hypot(moveX, moveY);
      input.current.aimX = moveX / length;
      input.current.aimY = moveY / length;
      user.x += (moveX / length) * 29 * dt;
      user.y += (moveY / length) * 29 * dt;
    }

    if (user.id === state.keeperId) {
      user.x = clamp(user.x, GOAL_LEFT - 5, GOAL_RIGHT + 5);
      user.y = clamp(user.y, 5, 17);
    } else {
      user.x = clamp(user.x, 4, 96);
      user.y = clamp(user.y, 15, 95);
    }

    for (const player of state.players) {
      if (player.id === USER_ID || player.id === state.keeperId) continue;

      if (state.ball.owner === player.id) {
        const weave = Math.sin(state.phaseTime * 2.4 + player.x) * 13;
        moveToward(player, 50 + weave, 5, 20, dt);
        if (player.y < 31) kickBall(state, player, true);
      } else {
        const lane = ((state.players.indexOf(player) % 3) - 1) * 3.4;
        moveToward(player, state.ball.x + lane, state.ball.y + 1.5, 17.5, dt);
      }
      player.x = clamp(player.x, 4, 96);
      player.y = clamp(player.y, 15, 95);
    }

    if (keeper.id !== USER_ID) {
      const targetX = state.ball.owner ? state.players.find((p) => p.id === state.ball.owner)?.x ?? state.ball.x : state.ball.x;
      moveToward(keeper, clamp(targetX, GOAL_LEFT - 4, GOAL_RIGHT + 4), 8, 19, dt);
      keeper.x = clamp(keeper.x, GOAL_LEFT - 5, GOAL_RIGHT + 5);
      keeper.y = clamp(keeper.y, 6, 13);
    }

    if (state.ball.owner) {
      const owner = state.players.find((player) => player.id === state.ball.owner);
      if (owner) {
        const towardGoal = owner.id === state.keeperId ? 1 : -1;
        state.ball.x = owner.x;
        state.ball.y = owner.y + towardGoal * 4.2;

        if (owner.id === USER_ID && input.current.shoot) kickBall(state, owner);

        if (owner.id !== state.keeperId) {
          const challengers = state.players.filter((player) =>
            player.id !== owner.id && player.id !== state.keeperId && Math.hypot(player.x - owner.x, player.y - owner.y) < 4.2,
          );
          if (challengers.length && Math.random() < dt * 1.15) {
            const thief = challengers[Math.floor(Math.random() * challengers.length)];
            state.ball.owner = thief.id;
            state.ball.lastTouch = thief.id;
            state.message = `${thief.name} AMEIBA!`;
          }
        }
      }
    } else {
      state.ball.x += state.ball.vx * dt;
      state.ball.y += state.ball.vy * dt;
      const drag = Math.pow(0.985, dt * 60);
      state.ball.vx *= drag;
      state.ball.vy *= drag;

      if (state.ball.x < 2 || state.ball.x > 98) {
        state.ball.x = clamp(state.ball.x, 2, 98);
        state.ball.vx *= -0.72;
      }
      if (state.ball.y > 98) {
        state.ball.y = 98;
        state.ball.vy *= -0.68;
      }

      if (state.ball.y < 1.8) {
        if (state.ball.x > GOAL_LEFT && state.ball.x < GOAL_RIGHT) {
          scoreGoal(state, state.ball.lastTouch);
          input.current.shoot = false;
          return;
        }
        state.ball.y = 1.8;
        state.ball.vy = Math.abs(state.ball.vy) * 0.7;
      }

      if (Math.hypot(keeper.x - state.ball.x, keeper.y - state.ball.y) < 5.1 && state.ball.vy < 0) {
        keeper.saves += 1;
        state.ball.owner = keeper.id;
        state.ball.lastTouch = keeper.id;
        state.phaseTime = 0;
        state.message = keeper.id === USER_ID ? "UMEOKOA! PIGA MBALI." : `${keeper.name} AMEOKOA!`;
        state.feed = [`🧤 ${keeper.name} ameokoa`, ...state.feed].slice(0, 3);
      } else if (Math.hypot(state.ball.vx, state.ball.vy) < 8) {
        const eligible = state.players
          .filter((player) => player.id !== state.keeperId && Math.hypot(player.x - state.ball.x, player.y - state.ball.y) < 4.7)
          .sort((a, b) => Math.hypot(a.x - state.ball.x, a.y - state.ball.y) - Math.hypot(b.x - state.ball.x, b.y - state.ball.y));
        if (eligible[0]) {
          state.ball.owner = eligible[0].id;
          state.ball.lastTouch = eligible[0].id;
          state.message = eligible[0].id === USER_ID ? "MPIRA NI WAKO — FUNGA!" : `${eligible[0].name} ana mpira`;
        }
      }
    }

    if (state.ball.owner === keeper.id && state.phaseTime > 0.85) {
      if (keeper.id !== USER_ID) kickBall(state, keeper, true);
      else state.message = "UMEOKOA — elekeza, kisha PIGA";
    }

    input.current.shoot = false;
  }, [kickBall, publish, scoreGoal]);

  useEffect(() => {
    let frame = 0;
    const loop = (now: number) => {
      if (!lastFrame.current) lastFrame.current = now;
      const dt = Math.min((now - lastFrame.current) / 1000, 0.04);
      lastFrame.current = now;
      step(dt);
      renderClock.current += dt;
      if (renderClock.current > 1 / 30) {
        renderClock.current = 0;
        publish();
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [publish, step]);

  useEffect(() => {
    const keys: Record<string, keyof typeof input.current> = {
      ArrowUp: "up", w: "up", W: "up", ArrowDown: "down", s: "down", S: "down",
      ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right",
    };
    const keyDown = (event: KeyboardEvent) => {
      if (keys[event.key]) {
        event.preventDefault();
        input.current[keys[event.key]] = true as never;
      }
      if (event.code === "Space") {
        event.preventDefault();
        input.current.shoot = true;
      }
    };
    const keyUp = (event: KeyboardEvent) => {
      if (keys[event.key]) input.current[keys[event.key]] = false as never;
    };
    window.addEventListener("keydown", keyDown);
    window.addEventListener("keyup", keyUp);
    return () => {
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("keyup", keyUp);
    };
  }, []);

  const sortedPlayers = useMemo(
    () => [...game.players].sort((a, b) => b.goals - a.goals || a.conceded - b.conceded || b.saves - a.saves),
    [game.players],
  );
  const userIsKeeper = game.keeperId === USER_ID;
  const winner = sortedPlayers[0];
  const clock = `${Math.floor(game.timeLeft / 60)}:${Math.floor(game.timeLeft % 60).toString().padStart(2, "0")}`;

  const setControl = (control: "up" | "down" | "left" | "right", active: boolean) => {
    input.current[control] = active;
  };

  const restart = () => {
    gameRef.current = makeGame();
    lastFrame.current = 0;
    publish();
  };

  return (
    <main className="game-shell">
      <header className="topbar">
        <div className="brand-block">
          <p className="eyebrow">MTAANI FOOTBALL</p>
          <h1>CHEZA<span>FUTAH</span></h1>
        </div>
        <div className="match-clock" aria-label={`${clock} remaining`}>
          <span>ROUND</span>
          <strong>{clock}</strong>
        </div>
        <button className="restart-small" type="button" onClick={restart}>↻ ANZA UPYA</button>
      </header>

      <section className="match-layout">
        <aside className="score-card left-panel">
          <div className="panel-heading">
            <span>MSIMAMO</span>
            <small>G / GA</small>
          </div>
          <ol className="standings">
            {sortedPlayers.map((player, index) => (
              <li key={player.id} className={player.id === USER_ID ? "is-user" : ""}>
                <span className="rank">{index + 1}</span>
                <span className="kit-dot" style={{ background: player.color }} />
                <span className="player-name">{player.name}{player.id === game.keeperId && <em>GK</em>}</span>
                <strong>{player.goals}</strong>
                <span>{player.conceded}</span>
              </li>
            ))}
          </ol>
          <div className="your-stats">
            <span>WEWE SASA</span>
            <strong>{userIsKeeper ? "🧤 KEEPER" : game.ball.owner === USER_ID ? "⚡ UNA MPIRA" : "🏃 UWANJANI"}</strong>
          </div>
        </aside>

        <div className="field-wrap">
          <div className="live-pill"><i /> LIVE • KANJO GROUNDS</div>
          <div className="field" role="application" aria-label="Playable ChezaFutah football pitch. Use arrow keys or touch controls to move and shoot.">
            <div className="field-grit" />
            <div className="halfway-line" />
            <div className="center-circle" />
            <div className="penalty-box" />
            <div className="goal-box" />
            <div className="goal-net"><span>F U N G A</span></div>

            {game.players.map((player) => {
              const isKeeper = player.id === game.keeperId;
              const hasBall = game.ball.owner === player.id;
              return (
                <div
                  key={player.id}
                  className={`pitch-player ${player.id === USER_ID ? "controlled" : ""} ${isKeeper ? "keeper" : ""} ${hasBall ? "has-ball" : ""}`}
                  style={{ left: `${player.x}%`, top: `${player.y}%`, "--kit": player.color } as React.CSSProperties}
                >
                  <span className="name-tag">{player.id === USER_ID ? "WEWE" : player.name}</span>
                  <span className="player-shadow" />
                  <span className="player-body">{isKeeper ? "1" : roster.findIndex((item) => item[0] === player.id) + 7}</span>
                  {isKeeper && <span className="keeper-gloves">●　●</span>}
                </div>
              );
            })}

            <div className="ball" style={{ left: `${game.ball.x}%`, top: `${game.ball.y}%` }}>◆</div>
            <div className="game-message" key={game.message}>{game.message}</div>

            {game.phase === "over" && (
              <div className="final-whistle">
                <p>FILIMBI YA MWISHO</p>
                <h2>{winner.id === USER_ID ? "UMESHINDA!" : `${winner.name} AMESHINDA`}</h2>
                <span>{winner.goals} goals • {winner.conceded} conceded</span>
                <button type="button" onClick={restart}>CHEZA TENA</button>
              </div>
            )}
          </div>
        </div>

        <aside className="right-panel">
          <div className="rules-card">
            <p className="eyebrow">SHERIA ZA MTAANI</p>
            <h2>Funga.<br />Linda.<br /><span>Rudi tena.</span></h2>
            <div className="rule"><b>01</b><p>Hakuna kupasiana.<br /><span>Kila mtu na bahati yake.</span></p></div>
            <div className="rule"><b>02</b><p>Ukifunga, unaingia goal.</p></div>
            <div className="rule"><b>03</b><p>Ukifungwa, rudi uwanjani.</p></div>
          </div>
          <div className="commentary-card">
            <span>UWANJANI</span>
            {game.feed.map((line, index) => <p key={`${line}-${index}`}>{line}</p>)}
          </div>
        </aside>
      </section>

      <section className="controls" aria-label="Game controls">
        <div className="dpad">
          <button aria-label="Move up" onPointerDown={() => setControl("up", true)} onPointerUp={() => setControl("up", false)} onPointerLeave={() => setControl("up", false)}>▲</button>
          <button aria-label="Move left" onPointerDown={() => setControl("left", true)} onPointerUp={() => setControl("left", false)} onPointerLeave={() => setControl("left", false)}>◀</button>
          <span />
          <button aria-label="Move right" onPointerDown={() => setControl("right", true)} onPointerUp={() => setControl("right", false)} onPointerLeave={() => setControl("right", false)}>▶</button>
          <button aria-label="Move down" onPointerDown={() => setControl("down", true)} onPointerUp={() => setControl("down", false)} onPointerLeave={() => setControl("down", false)}>▼</button>
        </div>
        <div className="control-hint">
          <strong>{userIsKeeper ? "LINDA LANGO" : "TAFUTA MPIRA"}</strong>
          <span>ARROWS / WASD + SPACE</span>
        </div>
        <button className="shoot-button" type="button" onPointerDown={() => { input.current.shoot = true; }}>
          <small>{userIsKeeper ? "ANZISHA" : "PIGA"}</small>
          <strong>SHUTI</strong>
        </button>
      </section>
    </main>
  );
}
