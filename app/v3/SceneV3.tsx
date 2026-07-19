"use client";

/* eslint-disable react-hooks/immutability -- the match engine uses mutable Three.js objects and refs inside the render loop */

import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { CanvasTexture, MathUtils, RepeatWrapping, SRGBColorSpace, Vector3 } from "three";
import { Line, Sky, Sparkles } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { BallCollider, CuboidCollider, Physics, RigidBody, type RapierRigidBody } from "@react-three/rapier";
import { useMemo, useRef } from "react";
import { MATCH_SECONDS, ROSTER, USER_ID, type ControlRef, type HudSnapshot, type MatchPhase } from "../v2/types";
import MocapPlayer from "./MocapPlayer";
import type { ActorV3, V3Quality } from "./types";

type MatchEngine = {
  actors: ActorV3[];
  keeperId: string;
  ballOwner: string | null;
  lastTouch: string;
  phase: MatchPhase;
  phaseClock: number;
  timeLeft: number;
  message: string;
  feed: string[];
  hudClock: number;
  cameraKick: number;
  goalScorer: string | null;
};

type GameSceneProps = {
  controls: ControlRef;
  onHud: (snapshot: HudSnapshot) => void;
  onEvent: (event: "kick" | "save" | "goal" | "whistle" | "tackle") => void;
  quality: V3Quality;
  paused: boolean;
};

const STARTS: Array<[number, number]> = [
  [0, 23],
  [0, -35],
  [-12, 10],
  [12, 8],
  [-7, 19],
  [8, 21],
  [1, 10],
];

function buildEngine(): MatchEngine {
  return {
    actors: ROSTER.map((player, index) => ({
      ...player,
      position: new Vector3(STARTS[index][0], 0, STARTS[index][1]),
      facing: index === 1 ? 0 : Math.PI,
      speed: 0,
      goals: 0,
      conceded: 0,
      saves: 0,
      holdTime: 0,
      isKeeper: player.id === "kamau",
      animation: "idle" as const,
      actionClock: 0,
    })),
    keeperId: "kamau",
    ballOwner: "kamau",
    lastTouch: "kamau",
    phase: "kickoff",
    phaseClock: 0,
    timeLeft: MATCH_SECONDS,
    message: "KAMAU ANAANZA — SOMA UWANJA",
    feed: ["KARIBU KANJO GROUNDS"],
    hudClock: 0,
    cameraKick: 0,
    goalScorer: null,
  };
}

function pushFeed(engine: MatchEngine, item: string) {
  engine.feed = [item, ...engine.feed].slice(0, 4);
}

function seededNoise(seed: number) {
  const value = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function snapshot(engine: MatchEngine): HudSnapshot {
  return {
    players: engine.actors.map(({ id, name, number, color, goals, conceded, saves }) => ({
      id, name, number, color, goals, conceded, saves,
    })),
    keeperId: engine.keeperId,
    ballOwner: engine.ballOwner,
    timeLeft: engine.timeLeft,
    phase: engine.phase,
    message: engine.message,
    feed: [...engine.feed],
  };
}

function Turf() {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const context = canvas.getContext("2d")!;
    const gradient = context.createLinearGradient(0, 0, 512, 0);
    gradient.addColorStop(0, "#174c2c");
    gradient.addColorStop(0.5, "#287243");
    gradient.addColorStop(1, "#16482a");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 512, 512);
    for (let index = 0; index < 9000; index += 1) {
      const lightness = 28 + seededNoise(index * 5 + 1) * 25;
      context.fillStyle = `hsla(${112 + seededNoise(index * 5 + 2) * 20}, 45%, ${lightness}%, ${0.09 + seededNoise(index * 5 + 3) * 0.16})`;
      context.fillRect(seededNoise(index * 5 + 4) * 512, seededNoise(index * 5 + 5) * 512, 1, 2 + seededNoise(index * 5 + 6) * 4);
    }
    const map = new CanvasTexture(canvas);
    map.wrapS = map.wrapT = RepeatWrapping;
    map.repeat.set(5, 8);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
    return map;
  }, []);

  const circle = useMemo(() => {
    const points: Array<[number, number, number]> = [];
    for (let index = 0; index <= 64; index += 1) {
      const angle = (index / 64) * Math.PI * 2;
      points.push([Math.cos(angle) * 6.5, 0.025, Math.sin(angle) * 6.5]);
    }
    return points;
  }, []);

  return (
    <group>
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.09, 0]}>
        <planeGeometry args={[50, 82, 1, 1]} />
        <meshStandardMaterial map={texture} roughness={0.92} color="#56a768" />
      </mesh>
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.075, -20.5]}>
        <planeGeometry args={[50, 41]} />
        <meshStandardMaterial color="#0b4d28" transparent opacity={0.13} />
      </mesh>
      <Line points={[[-24.5, 0.02, -40], [24.5, 0.02, -40], [24.5, 0.02, 40], [-24.5, 0.02, 40], [-24.5, 0.02, -40]]} color="#e9f1db" lineWidth={1.4} />
      <Line points={[[-24.5, 0.02, 0], [24.5, 0.02, 0]]} color="#e9f1db" lineWidth={1.2} />
      <Line points={circle} color="#e9f1db" lineWidth={1.2} />
      <Line points={[[-12, 0.02, -40], [-12, 0.02, -26], [12, 0.02, -26], [12, 0.02, -40]]} color="#e9f1db" lineWidth={1.2} />
      <Line points={[[-7.5, 0.02, -40], [-7.5, 0.02, -34], [7.5, 0.02, -34], [7.5, 0.02, -40]]} color="#e9f1db" lineWidth={1.2} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, -31.5]}>
        <circleGeometry args={[0.14, 24]} />
        <meshBasicMaterial color="#f3f5e9" />
      </mesh>
    </group>
  );
}

function Goal() {
  const netLines = useMemo(() => {
    const lines: Array<Array<[number, number, number]>> = [];
    for (let x = -7; x <= 7; x += 1) lines.push([[x, 0.2, -39.8], [x, 4.3, -39.8], [x, 4.3, -42.2], [x, 0.2, -42.2]]);
    for (let y = 0.5; y <= 4; y += 0.5) lines.push([[-7, y, -39.8], [7, y, -39.8], [7, y, -42.2], [-7, y, -42.2], [-7, y, -39.8]]);
    return lines;
  }, []);

  return (
    <group>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[0.12, 2.2, 0.12]} position={[-7.2, 2.2, -40]} restitution={0.45} />
        <CuboidCollider args={[0.12, 2.2, 0.12]} position={[7.2, 2.2, -40]} restitution={0.45} />
        <CuboidCollider args={[7.3, 0.12, 0.12]} position={[0, 4.4, -40]} restitution={0.45} />
        <CuboidCollider args={[7.3, 2.2, 0.12]} position={[0, 2.2, -42.3]} restitution={0.12} />
      </RigidBody>
      <mesh castShadow position={[-7.2, 2.2, -40]}><cylinderGeometry args={[0.13, 0.13, 4.4, 16]} /><meshStandardMaterial color="#f7f7f1" roughness={0.35} metalness={0.1} /></mesh>
      <mesh castShadow position={[7.2, 2.2, -40]}><cylinderGeometry args={[0.13, 0.13, 4.4, 16]} /><meshStandardMaterial color="#f7f7f1" roughness={0.35} metalness={0.1} /></mesh>
      <mesh castShadow rotation={[0, 0, Math.PI / 2]} position={[0, 4.4, -40]}><cylinderGeometry args={[0.13, 0.13, 14.4, 16]} /><meshStandardMaterial color="#f7f7f1" roughness={0.35} /></mesh>
      {netLines.map((points, index) => <Line key={index} points={points} color="#dfe8dc" transparent opacity={0.34} lineWidth={0.55} />)}
    </group>
  );
}

function Stadium({ quality }: { quality: V3Quality }) {
  const crowd = useMemo(() => Array.from({ length: quality === "ultra" ? 420 : quality === "balanced" ? 260 : 120 }, (_, index) => ({
    x: (index % 2 ? -1 : 1) * (27 + seededNoise(index * 3 + 1) * 6),
    y: 1.5 + seededNoise(index * 3 + 2) * 7,
    z: -38 + seededNoise(index * 3 + 3) * 76,
    color: ["#f6d32d", "#ee5d38", "#2ba9dd", "#f4eee0", "#4dbf6c"][index % 5],
  })), [quality]);

  return (
    <group>
      <Sky distance={160} sunPosition={[25, 18, 28]} inclination={0.48} azimuth={0.2} turbidity={7} rayleigh={2.5} />
      <color attach="background" args={["#8ec1d1"]} />
      <fog attach="fog" args={["#91b0ae", 72, 180]} />
      <hemisphereLight intensity={1.05} color="#dbefff" groundColor="#183d28" />
      <directionalLight
        castShadow={quality !== "performance"}
        position={[24, 35, 20]}
        intensity={2.2}
        color="#fff1ce"
        shadow-mapSize-width={quality === "ultra" ? 2048 : 1024}
        shadow-mapSize-height={quality === "ultra" ? 2048 : 1024}
        shadow-camera-left={-34}
        shadow-camera-right={34}
        shadow-camera-top={44}
        shadow-camera-bottom={-44}
      />
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 31, 0, 0]}>
          <mesh position={[0, 0.35, 0]}><boxGeometry args={[8.5, 0.7, 84]} /><meshStandardMaterial color="#6c665a" roughness={0.96} /></mesh>
          {[0, 1, 2, 3].map((tier) => (
            <mesh key={tier} position={[-side * (1.15 + tier * 0.68), 0.75 + tier * 0.72, 0]} receiveShadow>
              <boxGeometry args={[1.55, 0.62, 82]} />
              <meshStandardMaterial color={tier % 2 ? "#777268" : "#69655d"} roughness={0.92} />
            </mesh>
          ))}
          <mesh position={[-side * 4.45, 5.4, 0]} rotation={[0, 0, side * -0.13]} castShadow>
            <boxGeometry args={[7.8, 0.32, 84]} />
            <meshStandardMaterial color="#2c3432" roughness={0.55} metalness={0.46} />
          </mesh>
          {[-35, -18, 0, 18, 35].map((z) => (
            <mesh key={z} position={[-side * 2.6, 3.2, z]} rotation={[0, 0, side * -0.12]}>
              <boxGeometry args={[0.16, 5.2, 0.16]} />
              <meshStandardMaterial color="#343a38" metalness={0.7} roughness={0.38} />
            </mesh>
          ))}
        </group>
      ))}
      {[-1, 1].map((side) => (
        <group key={`fence-${side}`} position={[side * 25.15, 0, 0]}>
          {Array.from({ length: 18 }, (_, index) => -40 + index * 4.7).map((z) => (
            <mesh key={z} position={[0, 1.65, z]}>
              <cylinderGeometry args={[0.025, 0.032, 3.3, 6]} />
              <meshStandardMaterial color="#a8aaa2" metalness={0.72} roughness={0.42} />
            </mesh>
          ))}
          {[0.55, 1.15, 1.75, 2.35, 2.95].map((y) => (
            <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.012, 0.012, 80, 5]} />
              <meshStandardMaterial color="#a8aaa2" metalness={0.75} roughness={0.4} />
            </mesh>
          ))}
        </group>
      ))}
      <group position={[0, 0, 45]}>
        {Array.from({ length: 11 }, (_, index) => ({
          x: -38 + index * 7.6,
          height: 5 + seededNoise(index + 800) * 7,
          depth: 5 + seededNoise(index + 900) * 4,
          color: ["#b85f3e", "#d79b5c", "#765a48", "#4d7580"][index % 4],
        })).map((building, index) => (
          <group key={index} position={[building.x, 0, 0]}>
            <mesh position={[0, building.height / 2, 0]} receiveShadow>
              <boxGeometry args={[6.4, building.height, building.depth]} />
              <meshStandardMaterial color={building.color} roughness={0.94} />
            </mesh>
            {Array.from({ length: 3 }, (_, windowIndex) => (
              <mesh key={windowIndex} position={[-1.8 + windowIndex * 1.8, building.height * 0.62, -building.depth / 2 - 0.012]}>
                <planeGeometry args={[0.72, 0.9]} />
                <meshStandardMaterial color="#f8c86b" emissive="#e59b42" emissiveIntensity={0.45 + seededNoise(index * 10 + windowIndex)} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
      {[-18, -10, 10, 18].map((x, index) => (
        <group key={`bench-${x}`} position={[x, 0, 36.8]}>
          <mesh position={[0, 0.42, 0]} castShadow><boxGeometry args={[5.2, 0.12, 0.7]} /><meshStandardMaterial color={index % 2 ? "#e3b62c" : "#286950"} roughness={0.6} /></mesh>
          <mesh position={[0, 1.05, 0.32]} rotation={[-0.12, 0, 0]} castShadow><boxGeometry args={[5.2, 1.25, 0.1]} /><meshStandardMaterial color="#e6e1ce" roughness={0.75} /></mesh>
          {[-2.2, 2.2].map((leg) => <mesh key={leg} position={[leg, 0.22, 0]}><boxGeometry args={[0.12, 0.45, 0.55]} /><meshStandardMaterial color="#303836" metalness={0.5} /></mesh>)}
        </group>
      ))}
      {[-1, 1].map((side) => (
        <group key={`flag-${side}`} position={[side * 23, 0, -38]}>
          <mesh position={[0, 3.2, 0]}><cylinderGeometry args={[0.025, 0.04, 6.4, 8]} /><meshStandardMaterial color="#d8ddd8" metalness={0.68} /></mesh>
          <mesh position={[side * 0.7, 5.55, 0]} rotation={[0, side > 0 ? Math.PI : 0, 0]}>
            <planeGeometry args={[1.4, 0.72, 8, 3]} />
            <meshPhysicalMaterial color={side > 0 ? "#f1d735" : "#e95c3d"} roughness={0.56} side={2} />
          </mesh>
        </group>
      ))}
      {crowd.map((person, index) => (
        <mesh key={index} position={[person.x, person.y, person.z]} rotation={[0, Math.PI / 2, 0]}>
          <capsuleGeometry args={[0.12, 0.28, 3, 5]} />
          <meshStandardMaterial color={person.color} roughness={0.9} />
        </mesh>
      ))}
      {[-1, 1].map((side) => [-32, 30].map((z) => (
        <group key={`${side}-${z}`} position={[side * 25.5, 0, z]}>
          <mesh position={[0, 9, 0]}><cylinderGeometry args={[0.11, 0.18, 18, 10]} /><meshStandardMaterial color="#343b39" metalness={0.75} /></mesh>
          <mesh position={[-side * 0.8, 18, 0]} rotation={[0, 0, side * 0.08]}><boxGeometry args={[2.5, 1, 0.35]} /><meshStandardMaterial color="#dbe4dd" emissive="#fff4d4" emissiveIntensity={2} /></mesh>
          <spotLight position={[-side * 0.8, 18, 0]} target-position={[0, 0, -z]} intensity={quality === "ultra" ? 55 : 28} distance={90} angle={0.62} penumbra={0.8} color="#fff7df" />
        </group>
      )))}
      <Sparkles count={quality === "ultra" ? 80 : quality === "balanced" ? 45 : 20} scale={[52, 10, 80]} size={1.2} speed={0.08} opacity={0.18} color="#fff0bd" />
    </group>
  );
}

/* The V2 procedural player is kept here as a readable fallback for very old GPUs.
function PlayerActor({ actor, isUser }: { actor: ActorV3; isUser: boolean }) {
  const root = useRef<Group>(null);
  const leftArm = useRef<Group>(null);
  const rightArm = useRef<Group>(null);
  const leftLeg = useRef<Group>(null);
  const rightLeg = useRef<Group>(null);
  const previous = useRef(actor.position.clone());
  const strideTime = useRef(actor.number * 0.73);

  useFrame((_, delta) => {
    if (!root.current) return;
    const smoothing = 1 - Math.exp(-delta * 17);
    root.current.position.lerp(actor.position, smoothing);
    root.current.rotation.y = MathUtils.lerp(root.current.rotation.y, actor.facing, smoothing);
    const travelled = actor.position.distanceTo(previous.current);
    actor.speed = MathUtils.lerp(actor.speed, travelled / Math.max(delta, 0.001), 0.2);
    previous.current.copy(actor.position);
    strideTime.current += delta * (3.2 + Math.min(actor.speed, 10) * 0.95);
    const stride = Math.sin(strideTime.current) * Math.min(actor.speed / 9, 1) * 0.72;
    const armStride = stride * 0.72;
    if (leftLeg.current) leftLeg.current.rotation.x = stride;
    if (rightLeg.current) rightLeg.current.rotation.x = -stride;
    if (leftArm.current) leftArm.current.rotation.x = -armStride;
    if (rightArm.current) rightArm.current.rotation.x = armStride;
    root.current.position.y = Math.abs(Math.sin(strideTime.current * 2)) * Math.min(actor.speed / 10, 1) * 0.055;
  });

  return (
    <group ref={root} position={actor.position.toArray()} rotation={[0, actor.facing, 0]}>
      <group position={[0, 1.55, 0]}>
        <RoundedBox args={[0.95, 1.25, 0.46]} radius={0.17} smoothness={3} castShadow>
          <meshPhysicalMaterial color={actor.isKeeper ? "#171d1b" : actor.color} roughness={0.48} sheen={0.3} sheenColor={new Color(actor.color)} clearcoat={0.12} />
        </RoundedBox>
        <mesh position={[0, -0.72, 0]} castShadow><boxGeometry args={[0.94, 0.38, 0.5]} /><meshStandardMaterial color={actor.isKeeper ? "#dfe65d" : "#131b18"} roughness={0.66} /></mesh>
        <mesh position={[0, 0.05, -0.245]}><planeGeometry args={[0.42, 0.52]} /><meshBasicMaterial color="#f8f8ed" transparent opacity={0.9} /></mesh>
      </group>

      <group position={[0, 2.64, 0]}>
        <mesh castShadow><sphereGeometry args={[0.39, 24, 18]} /><meshPhysicalMaterial color={actor.skin} roughness={0.52} sheen={0.1} /></mesh>
        <mesh position={[0, 0.18, 0.02]} scale={[1.02, 0.52, 1.03]}><sphereGeometry args={[0.4, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color={actor.hair} roughness={0.9} /></mesh>
        <mesh position={[-0.14, 0.02, -0.36]}><sphereGeometry args={[0.035, 8, 8]} /><meshStandardMaterial color="#17110f" /></mesh>
        <mesh position={[0.14, 0.02, -0.36]}><sphereGeometry args={[0.035, 8, 8]} /><meshStandardMaterial color="#17110f" /></mesh>
      </group>

      <group ref={leftArm} position={[-0.56, 2.02, 0]}>
        <mesh position={[0, -0.42, 0]} castShadow><capsuleGeometry args={[0.13, 0.62, 6, 10]} /><meshStandardMaterial color={actor.color} roughness={0.55} /></mesh>
        <mesh position={[0, -0.93, 0]} castShadow><capsuleGeometry args={[0.105, 0.38, 6, 10]} /><meshStandardMaterial color={actor.skin} roughness={0.58} /></mesh>
        {actor.isKeeper && <mesh position={[0, -1.22, -0.04]} castShadow><boxGeometry args={[0.28, 0.22, 0.16]} /><meshStandardMaterial color="#eff25d" roughness={0.5} /></mesh>}
      </group>
      <group ref={rightArm} position={[0.56, 2.02, 0]}>
        <mesh position={[0, -0.42, 0]} castShadow><capsuleGeometry args={[0.13, 0.62, 6, 10]} /><meshStandardMaterial color={actor.color} roughness={0.55} /></mesh>
        <mesh position={[0, -0.93, 0]} castShadow><capsuleGeometry args={[0.105, 0.38, 6, 10]} /><meshStandardMaterial color={actor.skin} roughness={0.58} /></mesh>
        {actor.isKeeper && <mesh position={[0, -1.22, -0.04]} castShadow><boxGeometry args={[0.28, 0.22, 0.16]} /><meshStandardMaterial color="#eff25d" roughness={0.5} /></mesh>}
      </group>

      <group ref={leftLeg} position={[-0.25, 0.72, 0]}>
        <mesh position={[0, -0.43, 0]} castShadow><capsuleGeometry args={[0.16, 0.58, 7, 12]} /><meshStandardMaterial color={actor.skin} roughness={0.6} /></mesh>
        <mesh position={[0, -1.02, 0]} castShadow><capsuleGeometry args={[0.125, 0.48, 6, 10]} /><meshStandardMaterial color={actor.color} roughness={0.52} /></mesh>
        <mesh position={[0, -1.35, -0.09]} castShadow><boxGeometry args={[0.3, 0.18, 0.52]} /><meshStandardMaterial color="#101210" roughness={0.38} metalness={0.12} /></mesh>
      </group>
      <group ref={rightLeg} position={[0.25, 0.72, 0]}>
        <mesh position={[0, -0.43, 0]} castShadow><capsuleGeometry args={[0.16, 0.58, 7, 12]} /><meshStandardMaterial color={actor.skin} roughness={0.6} /></mesh>
        <mesh position={[0, -1.02, 0]} castShadow><capsuleGeometry args={[0.125, 0.48, 6, 10]} /><meshStandardMaterial color={actor.color} roughness={0.52} /></mesh>
        <mesh position={[0, -1.35, -0.09]} castShadow><boxGeometry args={[0.3, 0.18, 0.52]} /><meshStandardMaterial color="#101210" roughness={0.38} metalness={0.12} /></mesh>
      </group>

      <Html center position={[0, 3.45, 0]} distanceFactor={13} zIndexRange={[30, 0]}>
        <div className={`v2-nameplate ${isUser ? "is-user" : ""} ${actor.isKeeper ? "is-keeper" : ""}`}>
          <span>{actor.name}</span><b>{actor.isKeeper ? "GK" : actor.number}</b>
        </div>
      </Html>
      {isUser && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
          <ringGeometry args={[0.78, 0.94, 48]} />
          <meshBasicMaterial color="#ffe23b" transparent opacity={0.9} />
        </mesh>
      )}
    </group>
  );
}
*/

function Football() {
  const patches = [
    { position: [0, 0, -0.458] as const, rotation: [0, Math.PI, 0] as const },
    { position: [0, 0, 0.458] as const, rotation: [0, 0, 0] as const },
    { position: [0.458, 0, 0] as const, rotation: [0, Math.PI / 2, 0] as const },
    { position: [-0.458, 0, 0] as const, rotation: [0, -Math.PI / 2, 0] as const },
    { position: [0, 0.458, 0] as const, rotation: [-Math.PI / 2, 0, 0] as const },
    { position: [0, -0.458, 0] as const, rotation: [Math.PI / 2, 0, 0] as const },
  ];
  return (
    <group>
      <mesh castShadow receiveShadow>
        <sphereGeometry args={[0.47, 48, 32]} />
        <meshPhysicalMaterial color="#f8f7ef" roughness={0.38} clearcoat={0.32} clearcoatRoughness={0.45} />
      </mesh>
      {patches.map((patch, index) => (
        <mesh key={index} position={patch.position} rotation={patch.rotation}>
          <circleGeometry args={[0.155, 5]} />
          <meshPhysicalMaterial color={index % 3 === 0 ? "#131918" : "#262b2a"} roughness={0.5} clearcoat={0.2} polygonOffset polygonOffsetFactor={-2} />
        </mesh>
      ))}
      <mesh rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.34, 0.018, 8, 48]} /><meshStandardMaterial color="#e65732" roughness={0.4} /></mesh>
    </group>
  );
}

function CameraRig({ engine }: { engine: MatchEngine }) {
  const { camera } = useThree();
  const lookAt = useRef(new Vector3());
  const desired = useRef(new Vector3());

  useFrame((_, delta) => {
    const user = engine.actors.find((actor) => actor.id === USER_ID)!;
    if (user.isKeeper) {
      // Place the camera inside the goal and face upfield so the keeper can
      // read approaching attackers and react before the shot arrives.
      desired.current.set(user.position.x * 0.28, 5.8, -39.05);
      lookAt.current.set(user.position.x * 0.16, 1.25, 5);
    } else {
      const targetZ = engine.phase === "goal" ? -33 : user.position.z;
      desired.current.set(user.position.x * 0.42, 8.4, Math.min(35, targetZ + 15.5));
      lookAt.current.set(user.position.x * 0.25, 1.15, Math.min(-7, user.position.z - 10));
    }
    if (engine.cameraKick > 0) {
      desired.current.x += (Math.random() - 0.5) * engine.cameraKick;
      desired.current.y += (Math.random() - 0.5) * engine.cameraKick * 0.35;
      engine.cameraKick = Math.max(0, engine.cameraKick - delta * 2.8);
    }
    camera.position.lerp(desired.current, 1 - Math.exp(-delta * 3.2));
    camera.lookAt(lookAt.current);
  });
  return null;
}

function GameWorld({ controls, onHud, onEvent, quality, paused }: GameSceneProps) {
  const engine = useMemo(() => buildEngine(), []);
  const ball = useRef<RapierRigidBody>(null);
  const ballPosition = useRef(new Vector3(0, 0.55, -31));
  const moveTarget = useRef(new Vector3());
  const tempDirection = useRef(new Vector3());

  const publish = () => onHud(snapshot(engine));

  const findActor = (id: string | null) => engine.actors.find((actor) => actor.id === id);

  const moveActor = (actor: ActorV3, target: Vector3, speed: number, delta: number) => {
    tempDirection.current.subVectors(target, actor.position);
    tempDirection.current.y = 0;
    const distance = tempDirection.current.length();
    if (distance < 0.05) {
      actor.speed = MathUtils.lerp(actor.speed, 0, 0.16);
      return;
    }
    tempDirection.current.normalize();
    actor.position.addScaledVector(tempDirection.current, Math.min(distance, speed * delta));
    actor.facing = Math.atan2(tempDirection.current.x, tempDirection.current.z);
    actor.speed = speed;
  };

  const kick = (actor: ActorV3, keeperDistribution = false) => {
    if (!ball.current || engine.ballOwner !== actor.id) return;
    const targetX = keeperDistribution ? -15 + Math.random() * 30 : MathUtils.clamp(-actor.position.x * 0.12 + (Math.random() - 0.5) * 2.2, -5.8, 5.8);
    const targetZ = keeperDistribution ? 11 + Math.random() * 20 : -43;
    tempDirection.current.set(targetX - actor.position.x, keeperDistribution ? 3.2 : 1.2, targetZ - actor.position.z).normalize();
    const power = keeperDistribution ? 18 : 23.5;
    engine.ballOwner = null;
    engine.lastTouch = actor.id;
    actor.holdTime = 0;
    actor.animation = "kick";
    actor.actionClock = 0.58;
    ball.current.wakeUp();
    ball.current.setLinvel({ x: 0, y: 0, z: 0 }, true);
    ball.current.applyImpulse({ x: tempDirection.current.x * power, y: tempDirection.current.y * power, z: tempDirection.current.z * power }, true);
    ball.current.applyTorqueImpulse({ x: 2.8, y: 0.9, z: -tempDirection.current.x * 3.5 }, true);
    engine.phase = "play";
    engine.phaseClock = 0;
    engine.cameraKick = 0.34;
    engine.message = keeperDistribution
      ? actor.id === USER_ID ? "MPIRA UWANJANI — LINDA LANGO!" : "MPIRA UKO HURU — KIMBIA!"
      : `${actor.name} AMEPIGA SHUTI!`;
    onEvent("kick");
  };

  const setKeeper = (newKeeper: ActorV3, oldKeeper: ActorV3) => {
    engine.keeperId = newKeeper.id;
    engine.actors.forEach((actor) => { actor.isKeeper = actor.id === newKeeper.id; });
    newKeeper.position.set(0, 0, -35);
    newKeeper.facing = 0;
    oldKeeper.position.set((Math.random() - 0.5) * 14, 0, 17 + Math.random() * 7);
    oldKeeper.facing = Math.PI;
    newKeeper.animation = "idle";
    oldKeeper.animation = "idle";
    newKeeper.actionClock = 0;
    oldKeeper.actionClock = 0;
  };

  const goal = (scorer: ActorV3) => {
    const keeper = findActor(engine.keeperId)!;
    if (scorer.id === keeper.id) return;
    scorer.goals += 1;
    keeper.conceded += 1;
    engine.goalScorer = scorer.id;
    engine.phase = "goal";
    engine.phaseClock = 0;
    engine.ballOwner = null;
    scorer.animation = "celebrate";
    scorer.actionClock = 1.25;
    keeper.animation = "tackle";
    keeper.actionClock = 0.7;
    engine.message = scorer.id === USER_ID ? "GOOOAL! SASA LINDA LANGO" : `GOAL! ${scorer.name} ANAINGIA LANGONI`;
    pushFeed(engine, `⚽ ${scorer.name} ${scorer.goals} · ${keeper.name} AMETOKA`);
    engine.cameraKick = 1.1;
    ball.current?.setLinvel({ x: 0, y: 0, z: 0 }, true);
    onEvent("goal");
    publish();
  };

  useFrame((_, rawDelta) => {
    if (paused) return;
    const delta = Math.min(rawDelta, 0.035);
    if (!ball.current) return;
    engine.phaseClock += delta;
    engine.hudClock += delta;
    engine.actors.forEach((actor) => {
      actor.actionClock = Math.max(0, actor.actionClock - delta);
      if (actor.actionClock === 0 && actor.animation !== "idle") actor.animation = "idle";
    });
    const translation = ball.current.translation();
    ballPosition.current.set(translation.x, translation.y, translation.z);

    if (engine.phase !== "over" && engine.phase !== "goal") {
      engine.timeLeft = Math.max(0, engine.timeLeft - delta);
      if (engine.timeLeft <= 0) {
        engine.phase = "over";
        engine.message = "FILIMBI YA MWISHO";
        engine.ballOwner = null;
        onEvent("whistle");
        publish();
      }
    }

    if (engine.phase === "over") return;

    if (engine.phase === "goal") {
      if (engine.phaseClock > 1.25) {
        const scorer = findActor(engine.goalScorer)!;
        const oldKeeper = findActor(engine.keeperId)!;
        setKeeper(scorer, oldKeeper);
        engine.ballOwner = scorer.id;
        engine.lastTouch = scorer.id;
        engine.phase = "kickoff";
        engine.phaseClock = 0;
        engine.message = scorer.id === USER_ID ? "ELEKEZA MPIRA · ENTER KUANZA" : `${scorer.name} ANAANZA KUTOKA LANGONI`;
        ball.current.setTranslation({ x: 0, y: 0.52, z: -33.8 }, true);
        publish();
      }
      return;
    }

    const user = findActor(USER_ID)!;
    const keeper = findActor(engine.keeperId)!;

    // Match the street-game restart: nobody moves until the keeper has
    // deliberately released the ball, then every outfield player races for it.
    if (engine.phase === "kickoff") {
      engine.ballOwner = keeper.id;
      engine.lastTouch = keeper.id;
      keeper.facing = 0;
      engine.actors.forEach((actor) => {
        actor.speed = MathUtils.lerp(actor.speed, 0, 0.22);
      });

      const kickoffBall = { x: keeper.position.x, y: 0.48, z: keeper.position.z + 0.78 };
      ball.current.setTranslation(kickoffBall, true);
      ball.current.setLinvel({ x: 0, y: 0, z: 0 }, true);
      ballPosition.current.set(kickoffBall.x, kickoffBall.y, kickoffBall.z);

      if (keeper.id !== USER_ID && engine.phaseClock > 0.95) kick(keeper, true);
      if (keeper.id === USER_ID && controls.current.shoot) kick(keeper, true);
      controls.current.shoot = false;

      if (engine.hudClock > 0.12) {
        engine.hudClock = 0;
        publish();
      }
      return;
    }

    const xInput = Number(controls.current.right) - Number(controls.current.left);
    const zInput = Number(controls.current.down) - Number(controls.current.up);
    if (xInput || zInput) {
      moveTarget.current.set(user.position.x + xInput * 3, 0, user.position.z + zInput * 3);
      moveActor(user, moveTarget.current, controls.current.sprint ? 11.4 : 7.6, delta);
    } else {
      user.speed = MathUtils.lerp(user.speed, 0, 0.16);
    }

    if (user.isKeeper) {
      user.position.x = MathUtils.clamp(user.position.x, -8.5, 8.5);
      user.position.z = MathUtils.clamp(user.position.z, -37, -30.5);
    } else {
      user.position.x = MathUtils.clamp(user.position.x, -23.5, 23.5);
      user.position.z = MathUtils.clamp(user.position.z, -37.5, 38.5);
    }

    const keeperHolding = engine.phase === "play" && engine.ballOwner === keeper.id;

    for (const actor of engine.actors) {
      if (actor.id === USER_ID) continue;
      if (actor.isKeeper) {
        if (keeperHolding) {
          actor.facing = 0;
          actor.speed = MathUtils.lerp(actor.speed, 0, 0.22);
        } else {
          moveTarget.current.set(MathUtils.clamp(ballPosition.current.x, -7.8, 7.8), 0, -35.2);
          moveActor(actor, moveTarget.current, 6.6, delta);
        }
        actor.position.z = MathUtils.clamp(actor.position.z, -36.4, -32.2);
      } else if (engine.ballOwner === actor.id) {
        actor.holdTime += delta;
        const weave = Math.sin(engine.phaseClock * 2.3 + actor.number) * 4.2;
        moveTarget.current.set(weave, 0, -37);
        moveActor(actor, moveTarget.current, 7.2, delta);
        if (actor.position.z < -24 || actor.holdTime > 5.5) kick(actor);
      } else if (keeperHolding) {
        const resetLaneX = ((actor.number % 5) - 2) * 6.2;
        const resetLaneZ = 3 + ((actor.number * 7) % 24);
        moveTarget.current.set(resetLaneX, 0, resetLaneZ);
        moveActor(actor, moveTarget.current, 7.1, delta);
      } else {
        const lane = ((actor.number % 4) - 1.5) * 1.15;
        moveTarget.current.set(ballPosition.current.x + lane, 0, ballPosition.current.z + 0.7);
        moveActor(actor, moveTarget.current, 6.3 + (actor.number % 3) * 0.35, delta);
      }
      actor.position.x = MathUtils.clamp(actor.position.x, -23.4, 23.4);
      actor.position.z = MathUtils.clamp(actor.position.z, -37.5, 38.5);
    }

    const owner = findActor(engine.ballOwner);
    if (owner) {
      owner.holdTime += delta;
      const forwardX = Math.sin(owner.facing);
      const forwardZ = Math.cos(owner.facing);
      const foot = { x: owner.position.x + forwardX * 0.75, y: 0.48, z: owner.position.z + forwardZ * 0.75 };
      ball.current.setTranslation(foot, true);
      ball.current.setLinvel({ x: 0, y: 0, z: 0 }, true);
      ballPosition.current.set(foot.x, foot.y, foot.z);
    }

    if (keeperHolding && keeper.id !== USER_ID && engine.phaseClock > 1.05) {
      keeper.facing = 0;
      kick(keeper, true);
    }

    if (controls.current.shoot) {
      if (engine.ballOwner === USER_ID) {
        kick(user, user.isKeeper);
      } else {
        const carrier = findActor(engine.ballOwner);
        if (carrier && !carrier.isKeeper && carrier.position.distanceTo(user.position) < 2.25) {
          engine.ballOwner = USER_ID;
          engine.lastTouch = USER_ID;
          user.animation = "tackle";
          user.actionClock = 0.42;
          engine.message = "UMESHINDA MPIRA — SASA FUNGA!";
          pushFeed(engine, `⚡ WEWE AMEIBA KUTOKA ${carrier.name}`);
          onEvent("tackle");
        }
      }
    }
    controls.current.shoot = false;

    if (!engine.ballOwner && engine.phase === "play") {
      const velocity = ball.current.linvel();
      const ballSpeed = Math.hypot(velocity.x, velocity.y, velocity.z);
      const keeperDistance = Math.hypot(keeper.position.x - ballPosition.current.x, keeper.position.z - ballPosition.current.z);
      if (ballPosition.current.z < -31 && ballPosition.current.y < 2.7 && keeperDistance < 1.75) {
        engine.ballOwner = keeper.id;
        engine.lastTouch = keeper.id;
        keeper.saves += 1;
        keeper.holdTime = 0;
        keeper.animation = "save";
        keeper.actionClock = 0.82;
        engine.phaseClock = 0;
        engine.message = keeper.id === USER_ID ? "SAVE! ELEKEZA NA UPIGE ENTER" : `${keeper.name} AMEOKOA!`;
        pushFeed(engine, `🧤 ${keeper.name} AMEOKOA SHUTI`);
        onEvent("save");
      } else if (ballPosition.current.y < 1.1 && ballSpeed < 10.5) {
        const eligible = engine.actors
          .filter((actor) => !actor.isKeeper)
          .map((actor) => ({ actor, distance: Math.hypot(actor.position.x - ballPosition.current.x, actor.position.z - ballPosition.current.z) }))
          .filter((item) => item.distance < 1.35)
          .sort((a, b) => a.distance - b.distance)[0];
        if (eligible) {
          engine.ballOwner = eligible.actor.id;
          engine.lastTouch = eligible.actor.id;
          eligible.actor.holdTime = 0;
          engine.message = eligible.actor.id === USER_ID ? "MPIRA NI WAKO — VUNJA MTU!" : `${eligible.actor.name} ANA MPIRA`;
        }
      }

      if (ballPosition.current.z < -39.4 && Math.abs(ballPosition.current.x) < 7 && ballPosition.current.y < 4.35) {
        const scorer = findActor(engine.lastTouch);
        if (scorer && !scorer.isKeeper) goal(scorer);
      }
      if (ballPosition.current.y < -2 || ballPosition.current.z > 43) {
        ball.current.setTranslation({ x: 0, y: 1.2, z: 0 }, true);
        ball.current.setLinvel({ x: 0, y: 0, z: 0 }, true);
      }
    }

    if (engine.hudClock > 0.12) {
      engine.hudClock = 0;
      publish();
    }
  });

  return (
    <>
      <Stadium quality={quality} />
      <Turf />
      <Goal />
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[25, 0.08, 41]} position={[0, -0.1, 0]} friction={1.15} restitution={0.48} />
        <CuboidCollider args={[0.2, 2, 41]} position={[-25.2, 1, 0]} restitution={0.72} />
        <CuboidCollider args={[0.2, 2, 41]} position={[25.2, 1, 0]} restitution={0.72} />
        <CuboidCollider args={[25, 2, 0.2]} position={[0, 1, 41.2]} restitution={0.7} />
      </RigidBody>
      <RigidBody
        ref={ball}
        position={[0, 0.55, -33.8]}
        colliders={false}
        mass={0.43}
        restitution={0.66}
        friction={0.76}
        linearDamping={0.16}
        angularDamping={0.1}
        ccd
      >
        <BallCollider args={[0.47]} />
        <Football />
      </RigidBody>
      {engine.actors.map((actor) => <MocapPlayer key={actor.id} actor={actor} isUser={actor.id === USER_ID} paused={paused} />)}
      <CameraRig engine={engine} />
    </>
  );
}

export default function SceneV3(props: GameSceneProps) {
  return (
    <>
      <Physics gravity={[0, -18, 0]} timeStep={1 / 60} interpolate paused={props.paused}>
        <GameWorld {...props} />
      </Physics>
      {props.quality !== "performance" && (
        <EffectComposer multisampling={props.quality === "ultra" ? 4 : 2}>
          <Bloom intensity={props.quality === "ultra" ? 0.42 : 0.3} luminanceThreshold={1.05} luminanceSmoothing={0.42} mipmapBlur />
          <Vignette eskil={false} offset={0.18} darkness={0.62} />
        </EffectComposer>
      )}
    </>
  );
}
