import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { loadPersistentState, savePersistentState, worldFilePath } from "./persistence.js";

test("hawker progression uses its own save file without replacing the former island save", () => {
  assert.equal(worldFilePath.endsWith("hawker-world.json"), true);
});

test("world state is atomically persisted and restored", async () => {
  const directory = await mkdtemp(join(tmpdir(), "cozy-island-"));
  const path = join(directory, "world.json");
  const state = {
    version: 1 as const,
    streamNumber: 4,
    hearts: 125,
    likes: 900,
    structures: [{
      id: "house-1",
      kind: "house" as const,
      name: "Sunny's cottage",
      owner: "Sunny",
      districtId: "camp-beach",
      position: { x: 2, z: 3 },
    }],
    unlockedDistrictIds: ["camp-beach"],
    currentDistrictId: "camp-beach",
    hawker: {
      xp: 125,
      level: 2,
      rushMeter: 42,
      unlockedStalls: ["nasiLemak", "rotiCanai", "tehTarik", "charKwayTeow", "satay"] as const,
      decorations: ["lantern"],
      tables: 7,
      tableOwners: ["Mira"],
    },
    viewers: [{
      id: "viewer-1",
      name: "Sunny",
      lifetimeHearts: 125,
      rank: "Gardener",
      streak: 2,
      lastSeenStream: 4,
      followed: true,
    }],
  };
  try {
    await savePersistentState(state, path);
    const updated = { ...state, hearts: 150 };
    await savePersistentState(updated, path);
    assert.deepEqual(await loadPersistentState(path), updated);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
