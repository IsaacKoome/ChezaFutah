"use client";

/* eslint-disable react-hooks/immutability -- Three.js bones and animation actions are updated inside the render loop. */

import { Html, RoundedBox, useAnimations, useGLTF } from "@react-three/drei";
import { createPortal, useFrame } from "@react-three/fiber";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";
import {
  Bone,
  Color,
  Group,
  MathUtils,
  Mesh,
  MeshPhysicalMaterial,
  Object3D,
  Quaternion,
  Vector3,
} from "three";
import { useEffect, useMemo, useRef } from "react";
import type { ActorV3 } from "./types";

const MODEL_URL = "/assets/v3/mocap-player.glb";
const Y_AXIS = new Vector3(0, 1, 0);

function BoneSegment({
  bone,
  child,
  radius,
  material,
  scale = 1,
}: {
  bone?: Bone;
  child?: Bone;
  radius: number;
  material: MeshPhysicalMaterial;
  scale?: number;
}) {
  const transform = useMemo(() => {
    if (!bone || !child) return null;
    const direction = child.position.clone();
    const length = direction.length();
    if (!length) return null;
    const position = direction.clone().multiplyScalar(0.5);
    const quaternion = new Quaternion().setFromUnitVectors(Y_AXIS, direction.normalize());
    return { position, quaternion, length };
  }, [bone, child]);

  if (!bone || !transform) return null;
  return createPortal(
    <mesh position={transform.position} quaternion={transform.quaternion} castShadow receiveShadow scale={scale}>
      <capsuleGeometry args={[radius, Math.max(0.02, transform.length - radius * 2), 8, 16]} />
      <primitive object={material} attach="material" />
    </mesh>,
    bone,
  );
}

function FaceRig({ actor, head, skinMaterial }: { actor: ActorV3; head?: Bone; skinMaterial: MeshPhysicalMaterial }) {
  const eyelids = useRef<Group>(null);
  const mouth = useRef<Group>(null);
  const clock = useRef(actor.number * 0.61);

  useFrame((_, delta) => {
    clock.current += delta;
    const blinkWave = Math.sin(clock.current * 0.73 + Math.sin(clock.current * 0.21) * 1.8);
    const blink = blinkWave > 0.985 ? 0.12 : 1;
    if (eyelids.current) eyelids.current.scale.y = MathUtils.lerp(eyelids.current.scale.y, blink, 0.55);
    if (mouth.current) {
      const expression = actor.animation === "celebrate" ? 1.45 : actor.animation === "sprint" ? 1.18 : 1;
      mouth.current.scale.x = MathUtils.lerp(mouth.current.scale.x, expression, 0.16);
      mouth.current.scale.y = 0.72 + Math.abs(Math.sin(clock.current * 2.4)) * (actor.speed > 7 ? 0.55 : 0.12);
    }
  });

  if (!head) return null;
  return createPortal(
    <group position={[0, 0.085, -0.005]}>
      <mesh castShadow scale={[0.88, 1.08, 0.92]}>
        <sphereGeometry args={[0.12, 28, 24]} />
        <primitive object={skinMaterial} attach="material" />
      </mesh>
      <mesh position={[0, 0.086, 0.005]} scale={[0.93, 0.46, 0.93]} castShadow>
        <sphereGeometry args={[0.122, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={actor.hair} roughness={0.96} />
      </mesh>
      <group ref={eyelids}>
        {[-1, 1].map((side) => (
          <group key={side} position={[side * 0.043, 0.024, -0.101]}>
            <mesh scale={[1.25, 0.72, 0.36]}>
              <sphereGeometry args={[0.015, 12, 10]} />
              <meshPhysicalMaterial color="#f4eee4" roughness={0.28} clearcoat={0.18} />
            </mesh>
            <mesh position={[0, 0, -0.012]}>
              <sphereGeometry args={[0.0068, 12, 10]} />
              <meshPhysicalMaterial color="#231710" roughness={0.2} clearcoat={0.9} />
            </mesh>
            <mesh position={[0, 0.038, -0.001]} rotation={[0, 0, side * -0.08]}>
              <boxGeometry args={[0.04, 0.006, 0.009]} />
              <meshStandardMaterial color={actor.hair} roughness={0.88} />
            </mesh>
          </group>
        ))}
      </group>
      <mesh position={[0, -0.006, -0.119]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.018, 0.047, 12]} />
        <primitive object={skinMaterial} attach="material" />
      </mesh>
      <group ref={mouth} position={[0, -0.052, -0.108]}>
        <mesh scale={[1.1, 0.42, 0.3]}>
          <sphereGeometry args={[0.021, 16, 10]} />
          <meshStandardMaterial color="#4b211f" roughness={0.62} />
        </mesh>
      </group>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.109, 0.004, -0.002]} scale={[0.4, 0.72, 0.3]}>
          <sphereGeometry args={[0.04, 12, 10]} />
          <primitive object={skinMaterial} attach="material" />
        </mesh>
      ))}
    </group>,
    head,
  );
}

function RiggedKit({ actor, bones }: { actor: ActorV3; bones: Record<string, Bone | undefined> }) {
  const materials = useMemo(() => {
    const skin = new MeshPhysicalMaterial({
      color: new Color(actor.skin),
      roughness: 0.52,
      sheen: 0.24,
      sheenColor: new Color("#7e4d3a"),
      clearcoat: 0.08,
    });
    const jersey = new MeshPhysicalMaterial({
      color: new Color(actor.isKeeper ? "#131a18" : actor.color),
      roughness: 0.42,
      sheen: 0.75,
      sheenColor: new Color(actor.color),
      clearcoat: 0.06,
    });
    const shorts = new MeshPhysicalMaterial({ color: new Color(actor.isKeeper ? "#e5e84f" : "#101b19"), roughness: 0.6, sheen: 0.3 });
    const boots = new MeshPhysicalMaterial({ color: new Color("#101312"), roughness: 0.28, metalness: 0.08, clearcoat: 0.42 });
    return { skin, jersey, shorts, boots };
  }, [actor.color, actor.isKeeper, actor.skin]);

  const portal = (bone: Bone | undefined, node: React.ReactNode) => bone ? createPortal(node, bone) : null;

  return (
    <>
      <BoneSegment bone={bones.upperarm_l} child={bones.lowerarm_l} radius={0.054} material={materials.skin} />
      <BoneSegment bone={bones.upperarm_r} child={bones.lowerarm_r} radius={0.054} material={materials.skin} />
      <BoneSegment bone={bones.lowerarm_l} child={bones.hand_l} radius={0.047} material={materials.skin} />
      <BoneSegment bone={bones.lowerarm_r} child={bones.hand_r} radius={0.047} material={materials.skin} />
      <BoneSegment bone={bones.thigh_l} child={bones.calf_l} radius={0.085} material={materials.skin} />
      <BoneSegment bone={bones.thigh_r} child={bones.calf_r} radius={0.085} material={materials.skin} />
      <BoneSegment bone={bones.calf_l} child={bones.foot_l} radius={0.065} material={materials.jersey} />
      <BoneSegment bone={bones.calf_r} child={bones.foot_r} radius={0.065} material={materials.jersey} />

      {portal(bones.spine_02, (
        <RoundedBox args={[0.46, 0.47, 0.23]} radius={0.075} smoothness={4} position={[0, 0.055, 0]} castShadow>
          <primitive object={materials.jersey} attach="material" />
        </RoundedBox>
      ))}
      {portal(bones.pelvis, (
        <group>
          <RoundedBox args={[0.42, 0.28, 0.25]} radius={0.055} smoothness={3} position={[0, 0.15, 0]} castShadow>
            <primitive object={materials.shorts} attach="material" />
          </RoundedBox>
          <mesh position={[-0.1, 0.025, 0]} castShadow><sphereGeometry args={[0.105, 16, 12]} /><primitive object={materials.shorts} attach="material" /></mesh>
          <mesh position={[0.1, 0.025, 0]} castShadow><sphereGeometry args={[0.105, 16, 12]} /><primitive object={materials.shorts} attach="material" /></mesh>
        </group>
      ))}
      {(["upperarm_l", "upperarm_r"] as const).map((name) => portal(bones[name], (
        <mesh key={name} position={[0, 0.05, 0]} castShadow>
          <capsuleGeometry args={[0.075, 0.09, 6, 14]} />
          <primitive object={materials.jersey} attach="material" />
        </mesh>
      )))}
      {(["hand_l", "hand_r"] as const).map((name) => portal(bones[name], (
        <mesh key={name} position={[0, 0.03, 0]} castShadow>
          <sphereGeometry args={[actor.isKeeper ? 0.073 : 0.055, 16, 12]} />
          <meshPhysicalMaterial color={actor.isKeeper ? "#eaff54" : actor.skin} roughness={0.48} clearcoat={actor.isKeeper ? 0.28 : 0.05} />
        </mesh>
      )))}
      {(["foot_l", "foot_r"] as const).map((name) => portal(bones[name], (
        <RoundedBox key={name} args={[0.14, 0.26, 0.095]} radius={0.025} smoothness={2} position={[0, 0.09, -0.015]} castShadow>
          <primitive object={materials.boots} attach="material" />
        </RoundedBox>
      )))}
      <FaceRig actor={actor} head={bones.Head} skinMaterial={materials.skin} />
    </>
  );
}

export default function MocapPlayer({ actor, isUser, paused }: { actor: ActorV3; isUser: boolean; paused: boolean }) {
  const source = useGLTF(MODEL_URL);
  const rig = useMemo(() => cloneSkeleton(source.scene) as Group, [source.scene]);
  const root = useRef<Group>(null);
  const currentClip = useRef("");
  const previousPosition = useRef(actor.position.clone());
  const { actions, mixer } = useAnimations(source.animations, rig);

  useEffect(() => {
    mixer.timeScale = paused ? 0 : 1;
  }, [mixer, paused]);

  const bones = useMemo(() => {
    const result: Record<string, Bone | undefined> = {};
    rig.traverse((object: Object3D) => {
      if ((object as Mesh).isMesh) {
        object.visible = false;
        object.castShadow = false;
      }
      if ((object as Bone).isBone) result[object.name] = object as Bone;
    });
    return result;
  }, [rig]);

  useFrame((_, delta) => {
    if (!root.current) return;
    const smoothing = 1 - Math.exp(-delta * 16);
    root.current.position.lerp(actor.position, smoothing);
    root.current.rotation.y = MathUtils.lerp(root.current.rotation.y, actor.facing, smoothing);
    const measuredSpeed = actor.position.distanceTo(previousPosition.current) / Math.max(delta, 0.001);
    actor.speed = MathUtils.lerp(actor.speed, measuredSpeed, 0.16);
    previousPosition.current.copy(actor.position);

    const desired = actor.animation === "celebrate"
      ? "Dance_Loop"
      : actor.animation === "save"
        ? "Roll"
        : actor.speed > 8.4
          ? "Sprint_Loop"
          : actor.speed > 0.65
            ? "Jog_Fwd_Loop"
            : "Idle_Loop";
    const playbackRate = desired === "Sprint_Loop"
      ? MathUtils.clamp(actor.speed / 7.2, 1.35, 1.7)
      : desired === "Jog_Fwd_Loop"
        ? MathUtils.clamp(actor.speed / 4.7, 1.22, 1.55)
        : 1;
    if (desired !== currentClip.current) {
      const previousAction = actions[currentClip.current];
      const nextAction = actions[desired];
      previousAction?.fadeOut(0.16);
      nextAction?.reset().fadeIn(0.16).play();
      currentClip.current = desired;
    }
    actions[desired]?.setEffectiveTimeScale(playbackRate);

    if (actor.animation === "kick" && actor.actionClock > 0) {
      const progress = 1 - actor.actionClock / 0.58;
      const swing = Math.sin(MathUtils.clamp(progress, 0, 1) * Math.PI);
      if (bones.thigh_r) bones.thigh_r.rotation.x -= swing * 1.08;
      if (bones.calf_r) bones.calf_r.rotation.x += swing * 1.42;
      if (bones.spine_02) bones.spine_02.rotation.z -= swing * 0.16;
    }
  });

  return (
    <group ref={root} position={actor.position.toArray()} rotation={[0, actor.facing, 0]} scale={1.62}>
      <primitive object={rig} />
      <RiggedKit actor={actor} bones={bones} />
      <Html center position={[0, 2.12, 0]} distanceFactor={11} zIndexRange={[30, 0]}>
        <div className={`v2-nameplate v3-nameplate ${isUser ? "is-user" : ""} ${actor.isKeeper ? "is-keeper" : ""}`}>
          <span>{actor.name}</span><b>{actor.isKeeper ? "GK" : actor.number}</b>
        </div>
      </Html>
      {isUser && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.018, 0]}>
          <ringGeometry args={[0.56, 0.7, 64]} />
          <meshBasicMaterial color="#f5e442" transparent opacity={0.88} />
        </mesh>
      )}
    </group>
  );
}

useGLTF.preload(MODEL_URL);
