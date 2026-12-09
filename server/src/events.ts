export type EventType =
  | "join"
  | "like"
  | "chat"
  | "follow"
  | "share"
  | "gift"
  | "subscribe"
  | "viewerCount";

export const dishIds = [
  "nasiLemak",
  "chickenRice",
  "rotiCanai",
  "tehTarik",
  "satay",
  "charKwayTeow",
] as const;

export type DishId = typeof dishIds[number];

export const hawkerStallIds = [
  "nasiLemak",
  "rotiCanai",
  "tehTarik",
  "charKwayTeow",
  "satay",
  "iceKacang",
  "durianCart",
] as const;

export type HawkerStallId = typeof hawkerStallIds[number];

export interface HawkerProgression {
  xp: number;
  level: number;
  rushMeter: number;
  rushGoal: number;
  unlockedStalls: HawkerStallId[];
  decorations: string[];
  tables: number;
  tableOwners: string[];
}

export type PersistedHawkerProgression = Omit<HawkerProgression, "rushGoal">;

export interface NormalizedEvent {
  type: EventType;
  user: { id: string; name: string; avatarUrl?: string; rank?: string; streak?: number };
  count?: number;
  text?: string;
  dishId?: DishId;
  gift?: { name: string; diamonds: number; streak?: number; streakEnd?: boolean };
  ts: number;
}

export interface EventSource {
  readonly name: string;
  start(onEvent: (event: NormalizedEvent) => void, onStatus?: (status: string) => void): void;
  stop(): void;
  setIntervalMs?(intervalMs: number): void;
}

export interface PlacedObject {
  id: string;
  kind: "flower" | "house" | "decoration" | "building" | "landmark";
  name: string;
  owner: string;
  districtId: string;
  position: { x: number; z: number };
}

export type DistrictTheme = "beach" | "meadow" | "forest" | "village" | "farm" | "lake" | "mountain" | "sky";

export interface DistrictState {
  id: string;
  name: string;
  centerX: number;
  centerZ: number;
  theme: DistrictTheme;
  unlockHearts: number;
  elevation: number;
  unlocked: boolean;
}

export interface TerrainSettings {
  tilesPerSide: number;
  tileSize: number;
  islandRadius: number;
  seaLevel: number;
  districtRadius: number;
  districtRiseSec: number;
  dayNightCycleSec: number;
  autoTourDwellSec: number;
  propCullDistance: number;
  terrainRoughness: number;
}

export type GameCommand =
  | { kind: "spawn"; objects: PlacedObject[]; big?: boolean; flyover?: boolean }
  | {
      kind: "effect";
      effect: "bloomBurst" | "lanternFestival" | "water" | "wave" | "meteorShower" | "rainbow" | "rareAnimalVisit";
      user?: string;
      big?: boolean;
    }
  | { kind: "toast"; text: string; big?: boolean }
  | { kind: "combo"; user: string; count: number }
  | { kind: "unlock"; district: DistrictState; big: true }
  | { kind: "hawker"; action: "rush"; durationSec: number }
  | { kind: "hawker"; action: "share"; user: string }
  | { kind: "hawker"; action: "buildTable"; user: string; tableIndex: number }
  | { kind: "hawker"; action: "decoration"; user: string; decoration: string }
  | { kind: "hawker"; action: "unlockStall"; user: string; stall: HawkerStallId }
  | { kind: "hawker"; action: "bigEvent"; user: string; event: string }
  | { kind: "hawker"; action: "randomEvent"; event: string; durationSec: number };

export interface Supporter {
  id: string;
  name: string;
  hearts: number;
  rank?: string;
}

export interface WorldSnapshot {
  islandName: string;
  level: number;
  hearts: number;
  goal: number;
  likes: number;
  viewerCount: number;
  terrain: TerrainSettings;
  districts: DistrictState[];
  currentDistrictId: string;
  structures: PlacedObject[];
  hawker: HawkerProgression;
  supporters: Supporter[];
  recentEvents: NormalizedEvent[];
  activeBuff?: { name: string; expiresAt: number };
  nextScheduledEvent?: { id: string; name: string; startsAt: number };
  activeScheduledEvent?: { id: string; name: string; endsAt: number };
  vote?: {
    question: string;
    opensAt: number;
    closesAt: number;
    options: Array<{ id: string; label: string; votes: number }>;
  };
}
