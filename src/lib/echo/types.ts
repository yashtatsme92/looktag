import type { Look } from "@/lib/looks/types";

export type EchoLookCard = Omit<Look, "tags">;
export type EchoSignal = { kind: string; weight: number; label: string };
export type EchoMatch = { look: EchoLookCard; score: number; signals: EchoSignal[]; why: string };
export type EchoHouse = { id: string; name: string };
export type EchoResult = {
  source: EchoLookCard;
  matches: EchoMatch[];
  isSparse: boolean;
  isEmpty: boolean;
  version: "echo-v1";
  whyThese: string;
  house: EchoHouse | null;
};
