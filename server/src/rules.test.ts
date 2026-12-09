import assert from "node:assert/strict";
import test from "node:test";
import { loadRules } from "./config.js";
import type { NormalizedEvent, PlacedObject } from "./events.js";
import { RulesEngine, selectGiftTier } from "./rules.js";

const config = loadRules();
let objectId = 0;
function placeObject(kind: PlacedObject["kind"], owner: string, name: string): PlacedObject {
  objectId += 1;
  return { id: String(objectId), kind, owner, name, districtId: "camp-beach", position: { x: 0, z: 0 } };
}
function event(type: NormalizedEvent["type"], ts: number, extra: Partial<NormalizedEvent> = {}): NormalizedEvent {
  return { type, ts, user: { id: "viewer-1", name: "Sunny" }, ...extra };
}

test("gift tiers use diamond value and choose the highest matching tier", () => {
  assert.equal(selectGiftTier(config.giftTiers, 1)?.action, "decoration");
  assert.equal(selectGiftTier(config.giftTiers, 10)?.action, "unlockStall");
  assert.equal(selectGiftTier(config.giftTiers, 100)?.action, "bigEvent");
  assert.equal(selectGiftTier(config.giftTiers, 0), undefined);
});

test("a viewer's follow only builds once", () => {
  const engine = new RulesEngine(config);
  const first = engine.process(event("follow", 1_000), placeObject);
  const second = engine.process(event("follow", 2_000), placeObject);
  assert.equal(first.hearts, config.follow.hearts);
  assert.equal(first.commands.length, 0);
  assert.equal(second.hearts, 0);
  assert.equal(second.commands.length, 0);
});

test("follow history can be restored across server restarts", () => {
  const engine = new RulesEngine(config);
  engine.restoreFollowedUsers(["viewer-1"]);
  const restored = engine.process(event("follow", 1_000), placeObject);
  assert.equal(restored.hearts, 0);
  assert.equal(restored.commands.length, 0);
});

test("chat commands enforce per-viewer cooldowns", () => {
  const engine = new RulesEngine(config);
  const first = engine.process(event("chat", 10_000, { text: "!hello" }), placeObject);
  const blocked = engine.process(event("chat", 11_000, { text: "!hello" }), placeObject);
  const ready = engine.process(event("chat", 20_000, { text: "!hello" }), placeObject);
  assert.equal(first.commands.length, 1);
  assert.equal(blocked.hearts, config.chatHearts);
  assert.equal(blocked.commands.length, 0);
  assert.equal(ready.commands.length, 1);
});

test("gift combos display while running and award only when the streak ends", () => {
  const engine = new RulesEngine(config);
  const running = engine.process(event("gift", 1_000, {
    gift: { name: "Rose", diamonds: 10, streak: 2, streakEnd: false },
  }), placeObject);
  const ended = engine.process(event("gift", 2_000, {
    gift: { name: "Rose", diamonds: 10, streak: 3, streakEnd: true },
  }), placeObject);
  assert.equal(running.hearts, 0);
  assert.ok(running.commands.some((command) => command.kind === "combo" && command.count === 2));
  assert.equal(ended.hearts, 100);
  assert.equal(ended.commands.length, 0);
});

test("like bursts are rate-capped and use the configured per-like threshold", () => {
  const engine = new RulesEngine(config);
  const accepted = engine.process(event("like", 5_000, { count: 100 }), placeObject);
  const capped = engine.process(event("like", 5_500, { count: 100 }), placeObject);
  assert.equal(accepted.acceptedLikes, config.likesPerSecond);
  assert.equal(accepted.hearts, Math.floor(config.likesPerSecond / config.like.per) * config.like.hearts);
  assert.equal(accepted.commands.filter((command) => command.kind === "spawn").length, 0);
  assert.equal(capped.acceptedLikes, 0);

  const burstEngine = new RulesEngine(config);
  const burstOutcomes = [0, 1, 2, 3].map((second) =>
    burstEngine.process(event("like", (10 + second) * 1_000, { count: config.likesPerSecond }), placeObject),
  );
  assert.ok(burstOutcomes[3].commands.some((command) => command.kind === "effect" && command.effect === "bloomBurst"));
});
