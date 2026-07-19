import { Vector3 } from "three";

export type V3Quality = "ultra" | "balanced" | "performance";

export type ActorV3 = {
  id: string;
  name: string;
  number: number;
  color: string;
  skin: string;
  hair: string;
  position: Vector3;
  facing: number;
  speed: number;
  goals: number;
  conceded: number;
  saves: number;
  holdTime: number;
  isKeeper: boolean;
  animation: "idle" | "jog" | "sprint" | "kick" | "save" | "celebrate" | "tackle";
  actionClock: number;
};
