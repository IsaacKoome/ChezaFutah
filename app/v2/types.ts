import type { MutableRefObject } from "react";

export type PlayerScore = {
  id: string;
  name: string;
  number: number;
  color: string;
  goals: number;
  conceded: number;
  saves: number;
};

export type MatchPhase = "kickoff" | "play" | "goal" | "over";

export type HudSnapshot = {
  players: PlayerScore[];
  keeperId: string;
  ballOwner: string | null;
  timeLeft: number;
  phase: MatchPhase;
  message: string;
  feed: string[];
};

export type ControlState = {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  sprint: boolean;
  shoot: boolean;
};

export type ControlRef = MutableRefObject<ControlState>;

export const USER_ID = "wewe";
export const MATCH_SECONDS = 180;

export const ROSTER = [
  { id: "wewe", name: "WEWE", number: 7, color: "#f5d62e", skin: "#8b4f2f", hair: "#17120f" },
  { id: "kamau", name: "KAMAU", number: 1, color: "#ff5a36", skin: "#5f321f", hair: "#11100f" },
  { id: "akinyi", name: "AKINYI", number: 9, color: "#20aee9", skin: "#6b3924", hair: "#20130f" },
  { id: "otieno", name: "OTIENO", number: 10, color: "#8b5cf6", skin: "#4d291d", hair: "#0d0b0a" },
  { id: "wambui", name: "WAMBUI", number: 11, color: "#ec5f9d", skin: "#9a5a38", hair: "#231611" },
  { id: "kiptoo", name: "KIPTOO", number: 12, color: "#45c96b", skin: "#663722", hair: "#15100d" },
  { id: "omondi", name: "OMONDI", number: 13, color: "#f59a23", skin: "#744126", hair: "#15100d" },
] as const;

export function createInitialHud(): HudSnapshot {
  return {
    players: ROSTER.map(({ id, name, number, color }) => ({
      id,
      name,
      number,
      color,
      goals: 0,
      conceded: 0,
      saves: 0,
    })),
    keeperId: "kamau",
    ballOwner: "kamau",
    timeLeft: MATCH_SECONDS,
    phase: "kickoff",
    message: "KAMAU ANAANZA — SOMA UWANJA",
    feed: ["KARIBU KANJO GROUNDS"],
  };
}
