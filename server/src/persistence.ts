import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { hawkerStallIds, type PersistedHawkerProgression, type PlacedObject } from "./events.js";

export interface PersistedViewer {
  id: string;
  name: string;
  lifetimeHearts: number;
  rank: string;
  streak: number;
  lastSeenStream: number;
  followed: boolean;
}

export interface PersistentState {
  version: 1;
  streamNumber: number;
  hearts: number;
  likes: number;
  structures: PlacedObject[];
  unlockedDistrictIds: string[];
  currentDistrictId: string;
  activeBuff?: { name: string; expiresAt: number };
  hawker?: PersistedHawkerProgression;
  viewers: PersistedViewer[];
}

const serverDirectory = fileURLToPath(new URL("../", import.meta.url));
export const worldFilePath = resolve(serverDirectory, "data", "hawker-world.json");

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isPlacedObject(value: unknown): value is PlacedObject {
  if (!isRecord(value) || !isRecord(value.position)) return false;
  return typeof value.id === "string" &&
    ["flower", "house", "decoration", "building", "landmark"].includes(String(value.kind)) &&
    typeof value.name === "string" &&
    typeof value.owner === "string" &&
    typeof value.districtId === "string" &&
    typeof value.position.x === "number" && Number.isFinite(value.position.x) &&
    typeof value.position.z === "number" && Number.isFinite(value.position.z);
}

function isPersistedViewer(value: unknown): value is PersistedViewer {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    isNonNegativeInteger(value.lifetimeHearts) &&
    typeof value.rank === "string" &&
    isNonNegativeInteger(value.streak) &&
    isNonNegativeInteger(value.lastSeenStream) &&
    typeof value.followed === "boolean";
}

function isPersistedHawkerProgression(value: unknown): value is PersistedHawkerProgression {
  return isRecord(value) &&
    isNonNegativeInteger(value.xp) &&
    isNonNegativeInteger(value.level) && value.level >= 1 &&
    isNonNegativeInteger(value.rushMeter) &&
    Array.isArray(value.unlockedStalls) &&
    value.unlockedStalls.every((stall) => typeof stall === "string" && hawkerStallIds.includes(stall as typeof hawkerStallIds[number])) &&
    Array.isArray(value.decorations) && value.decorations.every((decoration) => typeof decoration === "string") &&
    isNonNegativeInteger(value.tables) && value.tables >= 6 &&
    Array.isArray(value.tableOwners) && value.tableOwners.every((owner) => typeof owner === "string") &&
    value.tableOwners.length <= value.tables - 6;
}

export function isPersistentState(value: unknown): value is PersistentState {
  return isRecord(value) &&
    value.version === 1 &&
    isNonNegativeInteger(value.streamNumber) &&
    isNonNegativeInteger(value.hearts) &&
    isNonNegativeInteger(value.likes) &&
    Array.isArray(value.structures) && value.structures.every(isPlacedObject) &&
    Array.isArray(value.unlockedDistrictIds) && value.unlockedDistrictIds.every((id) => typeof id === "string") &&
    typeof value.currentDistrictId === "string" &&
    Array.isArray(value.viewers) && value.viewers.every(isPersistedViewer) &&
    (value.activeBuff === undefined ||
      (isRecord(value.activeBuff) &&
        typeof value.activeBuff.name === "string" &&
        typeof value.activeBuff.expiresAt === "number" &&
        Number.isFinite(value.activeBuff.expiresAt))) &&
    (value.hawker === undefined || isPersistedHawkerProgression(value.hawker));
}

export async function loadPersistentState(path = worldFilePath): Promise<PersistentState> {
  let contents: string;
  try {
    contents = await readFile(path, "utf8");
  } catch (error) {
    if (isRecord(error) && error.code === "ENOENT") {
      return {
        version: 1,
        streamNumber: 0,
        hearts: 0,
        likes: 0,
        structures: [],
        unlockedDistrictIds: [],
        currentDistrictId: "camp-beach",
        viewers: [],
      };
    }
    throw error;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(contents);
  } catch (error) {
    throw new Error(`Could not parse saved world at ${path}`, { cause: error });
  }
  if (!isPersistentState(parsed)) throw new Error(`Saved world at ${path} has an invalid format`);
  return parsed;
}

export async function savePersistentState(state: PersistentState, path = worldFilePath): Promise<void> {
  const directory = resolve(path, "..");
  await mkdir(directory, { recursive: true });
  const temporaryPath = `${path}.${process.pid}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify(state, null, 2)}\n`, "utf8");
  await rename(temporaryPath, path);
}
