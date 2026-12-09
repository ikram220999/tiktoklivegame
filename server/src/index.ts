import { watch } from "node:fs";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { config as loadDotEnv } from "dotenv";
import { WebSocket, WebSocketServer } from "ws";
import { MockEventSource } from "./adapters/mock.js";
import { TikTokEventSource } from "./adapters/tiktok.js";
import { configPath, loadRules } from "./config.js";
import { hawkerStallIds, type DistrictState, type EventSource, type GameCommand, type NormalizedEvent, type PlacedObject, type Supporter, type WorldSnapshot } from "./events.js";
import { loadPersistentState, savePersistentState, type PersistedViewer, type PersistentState, worldFilePath } from "./persistence.js";
import { recordViewerVisit } from "./progression.js";
import { resolveDish } from "./orders.js";
import { GameCommandQueue } from "./queue.js";
import { LiveEventQueue } from "./live-queue.js";
import { getViewerRank, isAllowedName, RulesEngine, selectGiftTier } from "./rules.js";
import { EventScheduler, loadScheduleConfig, schedulePath, type ScheduleConfig } from "./schedule.js";

const envResult = loadDotEnv({ path: fileURLToPath(new URL("../../.env", import.meta.url)) });
if (envResult.error && envResult.error.code !== "ENOENT") throw envResult.error;

const host = "127.0.0.1";
const port = Number(process.env.PORT ?? 3001);
let config = loadRules();
let scheduleConfig: ScheduleConfig = loadScheduleConfig();
const savedState = await loadPersistentState();
savedState.streamNumber += 1;
const httpServer = createServer();
const webSocketServer = new WebSocketServer({ server: httpServer, path: "/ws" });
const tiktokUsername = process.env.TIKTOK_USERNAME?.trim();
const eventSource: EventSource = tiktokUsername
  ? new TikTokEventSource(tiktokUsername)
  : new MockEventSource(config.mockIntervalSec * 1000);
const rules = new RulesEngine(config);
rules.restoreFollowedUsers(savedState.viewers.filter((viewer) => viewer.followed).map((viewer) => viewer.id));
const supporterHearts = new Map<string, Supporter>();
const viewerProgress = new Map<string, PersistedViewer>(savedState.viewers.map((viewer) => [viewer.id, viewer]));
const hawkerProgress: WorldSnapshot["hawker"] = {
  xp: savedState.hawker?.xp ?? 0,
  level: savedState.hawker?.level ?? 1,
  rushMeter: savedState.hawker?.rushMeter ?? 0,
  rushGoal: config.rushHour.likeThreshold,
  unlockedStalls: savedState.hawker?.unlockedStalls ??
    ["nasiLemak", "rotiCanai", "tehTarik", "charKwayTeow"],
  decorations: savedState.hawker?.decorations ?? [],
  tables: savedState.hawker?.tables ?? 6,
  tableOwners: savedState.hawker?.tableOwners ?? [],
};
let sourceStatus = "connecting";
let scheduler: EventScheduler | undefined;
let paused = false;
const initiallyUnlocked = new Set(savedState.unlockedDistrictIds);
const initialDistricts: DistrictState[] = config.districts.map((district, index) => ({
  ...district,
  unlocked: index === 0 || initiallyUnlocked.has(district.id) || savedState.hearts >= district.unlockHearts,
}));
const restoredCurrentDistrict = initialDistricts.find(
  (district) => district.id === savedState.currentDistrictId && district.unlocked,
);
const currentDistrictId = restoredCurrentDistrict?.id ??
  [...initialDistricts].reverse().find((district) => district.unlocked)?.id ??
  initialDistricts[0].id;

const world: WorldSnapshot = {
  islandName: "TEMPAT MAKAN",
  level: initialDistricts.filter((district) => district.unlocked).length,
  hearts: savedState.hearts,
  goal: initialDistricts.find((district) => !district.unlocked)?.unlockHearts ?? savedState.hearts,
  likes: savedState.likes,
  viewerCount: 0,
  terrain: config.terrain,
  districts: initialDistricts,
  currentDistrictId,
  structures: savedState.structures,
  hawker: hawkerProgress,
  supporters: [],
  recentEvents: [],
  ...(savedState.activeBuff && savedState.activeBuff.expiresAt > Date.now()
    ? { activeBuff: savedState.activeBuff }
    : {}),
};

function broadcast(payload: object): void {
  const message = JSON.stringify(payload);
  for (const client of webSocketServer.clients) {
    if (client.readyState === WebSocket.OPEN) client.send(message);
  }
}

function broadcastWorld(): void {
  if (scheduler) {
    const scheduled = scheduler.snapshot();
    world.nextScheduledEvent = scheduled.nextScheduledEvent;
    world.activeScheduledEvent = scheduled.activeScheduledEvent;
    world.vote = scheduled.vote;
  }
  broadcast({ type: "world", world });
}

function persistentSnapshot(): PersistentState {
  return {
    version: 1,
    streamNumber: savedState.streamNumber,
    hearts: world.hearts,
    likes: world.likes,
    structures: world.structures,
    unlockedDistrictIds: world.districts.filter((district) => district.unlocked).map((district) => district.id),
    currentDistrictId: world.currentDistrictId,
    hawker: {
      xp: world.hawker.xp,
      level: world.hawker.level,
      rushMeter: world.hawker.rushMeter,
      unlockedStalls: [...world.hawker.unlockedStalls],
      decorations: [...world.hawker.decorations],
      tables: world.hawker.tables,
      tableOwners: [...world.hawker.tableOwners],
    },
    ...(world.activeBuff && world.activeBuff.expiresAt > Date.now() ? { activeBuff: world.activeBuff } : {}),
    viewers: [...viewerProgress.values()],
  };
}

let pendingSave = Promise.resolve();
function saveWorld(): Promise<void> {
  const snapshot = persistentSnapshot();
  pendingSave = pendingSave
    .catch(() => undefined)
    .then(() => savePersistentState(snapshot))
    .catch((error: unknown) => {
      console.error("Could not save world state:", error);
      throw error;
    });
  return pendingSave;
}

function safeEvent(event: NormalizedEvent): NormalizedEvent {
  const displayName = isAllowedName(event.user.name, config.blockedNames) ? event.user.name : "Hawker customer";
  return { ...event, user: { ...event.user, name: displayName } };
}

function updateViewerProgress(event: NormalizedEvent): PersistedViewer {
  const viewer = recordViewerVisit(
    viewerProgress.get(event.user.id),
    event.user.id,
    event.user.name,
    savedState.streamNumber,
    config.ranks,
  );
  viewerProgress.set(viewer.id, viewer);
  event.user.streak = viewer.streak;
  return viewer;
}

function placeObject(
  kind: PlacedObject["kind"],
  owner: string,
  name: string,
  _index: number,
  proposedCount: number,
): PlacedObject | undefined {
  const district = world.districts.find((entry) => entry.id === world.currentDistrictId);
  if (!district || !district.unlocked) return undefined;
  const districtStructures = world.structures.filter((object) => object.districtId === district.id).length;
  const slot = districtStructures + proposedCount;
  if (slot >= config.maxStructures) return undefined;
  const angle = slot * Math.PI * (3 - Math.sqrt(5));
  const radius = config.layout.plotRadius * Math.sqrt((slot + 1) / config.maxStructures);
  return {
    id: `${Date.now().toString(36)}-${slot}-${Math.random().toString(36).slice(2, 7)}`,
    kind,
    name,
    owner,
    districtId: district.id,
    position: {
      x: district.centerX + config.layout.centerX + Math.cos(angle) * radius,
      z: district.centerZ + config.layout.centerZ + Math.sin(angle) * radius,
    },
  };
}

function updateDistrictProgress(commands: GameCommand[]): void {
  for (const district of world.districts) {
    if (district.unlocked || world.hearts < district.unlockHearts) continue;
    district.unlocked = true;
    world.currentDistrictId = district.id;
    commands.push({ kind: "unlock", district: { ...district }, big: true });
  }
  world.level = world.districts.filter((district) => district.unlocked).length;
  world.goal = world.districts.find((district) => !district.unlocked)?.unlockHearts ?? world.hearts;
}

function weightedChoice<T extends { weight: number }>(items: T[]): T {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  let choice = Math.random() * total;
  for (const item of items) {
    choice -= item.weight;
    if (choice < 0) return item;
  }
  const last = items[items.length - 1];
  if (!last) throw new Error("Cannot choose from an empty weighted list.");
  return last;
}

function updateHawkerProgress(commands: GameCommand[]): void {
  const thresholds = config.progression.levelThresholds;
  let level = 1;
  for (let index = 1; index < thresholds.length; index += 1) {
    if (world.hawker.xp >= thresholds[index]) level = index + 1;
  }
  world.hawker.level = level;
  for (const stall of config.progression.stalls) {
    if (stall.unlockLevel > level || world.hawker.unlockedStalls.includes(stall.id)) continue;
    world.hawker.unlockedStalls.push(stall.id);
    commands.push({ kind: "hawker", action: "unlockStall", stall: stall.id, user: "Regulars" });
  }
}

function addGiftReaction(event: NormalizedEvent, commands: GameCommand[]): void {
  const gift = event.gift;
  if (event.type !== "gift" || !gift || gift.streakEnd === false) return;
  const tier = selectGiftTier(config.giftTiers, gift.diamonds * Math.max(1, Math.floor(gift.streak ?? 1)));
  if (!tier) return;
  const user = event.user.name;
  if (tier.action === "decoration") {
    const available = config.progression.decorations.filter((item) => !world.hawker.decorations.includes(item));
    const decoration = available[0] ?? config.progression.decorations[world.hawker.decorations.length % config.progression.decorations.length];
    if (!world.hawker.decorations.includes(decoration)) world.hawker.decorations.push(decoration);
    commands.push({ kind: "hawker", action: "decoration", user, decoration });
  } else if (tier.action === "unlockStall") {
    const stall = hawkerStallIds.find((id) =>
      config.progression.stalls.some((entry) => entry.id === id) && !world.hawker.unlockedStalls.includes(id),
    );
    if (stall) {
      world.hawker.unlockedStalls.push(stall);
      commands.push({ kind: "hawker", action: "unlockStall", user, stall });
    } else {
      const decoration = config.progression.decorations[world.hawker.decorations.length % config.progression.decorations.length];
      if (!world.hawker.decorations.includes(decoration)) world.hawker.decorations.push(decoration);
      commands.push({ kind: "hawker", action: "decoration", user, decoration });
    }
  } else {
    const eventChoice = weightedChoice(config.progression.bigGiftEvents);
    commands.push({ kind: "hawker", action: "bigEvent", user, event: eventChoice.id });
  }
}

function processEvent(input: NormalizedEvent): void {
  if (paused) return;
  const event = safeEvent(input);
  if (event.type === "chat") event.dishId = resolveDish(event.text, config.dishKeywords);
  const viewer = event.type === "viewerCount" ? undefined : updateViewerProgress(event);
  const proposed: PlacedObject[] = [];
  const outcome = rules.process(event, (kind, owner, name, index) => {
    const object = placeObject(kind, owner, name, index, proposed.length);
    if (object) proposed.push(object);
    return object;
  });
  if (event.type === "follow" && viewer) viewer.followed = true;
  if (event.type === "chat") {
    const voteMatch = event.text?.trim().match(/^!vote\s+([a-z0-9_-]+)\s*$/i);
    if (voteMatch) {
      const voteResult = scheduler?.submitVote(event.user.id, voteMatch[1]) ?? "closed";
      if (voteResult === "accepted") {
        outcome.commands.push({ kind: "toast", text: `${event.user.name}'s vote was counted!` });
      } else if (voteResult === "closed") {
        outcome.commands.push({ kind: "toast", text: "There is no island vote open right now." });
      } else {
        outcome.commands.push({ kind: "toast", text: "Vote with one of the options shown on the island." });
      }
    }
  }
  const multiplier = world.activeBuff?.expiresAt && world.activeBuff.expiresAt > event.ts ? 2 : 1;
  const earnedHearts = outcome.hearts * multiplier;
  world.hearts += earnedHearts;
  world.hawker.xp += earnedHearts;
  if (event.type === "follow" && outcome.hearts > 0) {
    if (world.hawker.tables < 12) {
      const tableIndex = world.hawker.tables;
      world.hawker.tables += 1;
      world.hawker.tableOwners.push(event.user.name);
      outcome.commands.push({ kind: "hawker", action: "buildTable", user: event.user.name, tableIndex });
    }
  }
  if (event.type === "like") {
    world.hawker.rushMeter += outcome.acceptedLikes;
    if (world.hawker.rushMeter >= config.rushHour.likeThreshold) {
      world.hawker.rushMeter %= config.rushHour.likeThreshold;
      outcome.commands.push({ kind: "hawker", action: "rush", durationSec: config.rushHour.durationSec });
    }
  }
  addGiftReaction(event, outcome.commands);
  updateHawkerProgress(outcome.commands);
  if (viewer) {
    viewer.lifetimeHearts += earnedHearts;
    viewer.rank = getViewerRank(viewer.lifetimeHearts, config.ranks);
    event.user.rank = viewer.rank;
  }
  updateDistrictProgress(outcome.commands);
  if (event.type === "like") world.likes += outcome.acceptedLikes;
  if (event.type === "viewerCount") world.viewerCount = Math.max(0, Math.floor(event.count ?? world.viewerCount));

  if (earnedHearts > 0) {
    const current = supporterHearts.get(event.user.id) ?? {
      id: event.user.id,
      name: event.user.name,
      hearts: 0,
    };
    current.name = event.user.name;
    current.hearts += earnedHearts;
    if (viewer) current.rank = viewer.rank;
    supporterHearts.set(event.user.id, current);
    world.supporters = [...supporterHearts.values()]
      .sort((left, right) => right.hearts - left.hearts)
      .slice(0, 3);
  }

  const waterActivated = outcome.commands.some((command) =>
    command.kind === "effect" && command.effect === "water",
  );
  if (waterActivated) {
    world.activeBuff = { name: "Fast growth", expiresAt: event.ts + config.waterBuffSec * 1000 };
  }

  world.recentEvents.unshift(event);
  world.recentEvents.length = Math.min(world.recentEvents.length, 4);
  if (scheduler) {
    const scheduled = scheduler.snapshot();
    world.nextScheduledEvent = scheduled.nextScheduledEvent;
    world.activeScheduledEvent = scheduled.activeScheduledEvent;
    world.vote = scheduled.vote;
  }
  broadcast({ type: "event", event, world });

  for (const command of outcome.commands) {
    const queuedCommand = command.kind === "toast" && command.text === "Island stats are on their way!"
      ? { ...command, text: `${world.hearts} hawker hearts · level ${world.hawker.level}` }
      : command;
    const accepted = commandQueue.enqueue(queuedCommand);
    if (accepted && queuedCommand.kind === "spawn") world.structures.push(...queuedCommand.objects);
    else if (!accepted) console.warn("Game event queue is full; a command was dropped");
  }
}

const commandQueue = new GameCommandQueue(
  config.maxEventQueue,
  (command: GameCommand) => broadcast({ type: "game.command", command }),
  config.queueStepMs,
  config.bigAnimationSec * 1000,
);
const liveEventQueue = new LiveEventQueue(
  config.inboundEventQueue.capacity,
  config.inboundEventQueue.stepMs,
  config.inboundEventQueue.commentCooldownMs,
  processEvent,
);

function announceScheduledEvent(event: { id: string; name: string; durationSec: number }): void {
  const accepted = commandQueue.enqueue({
    kind: "hawker",
    action: "randomEvent",
    event: event.id,
    durationSec: event.durationSec,
  });
  if (!accepted) console.warn(`Scheduled event "${event.name}" was dropped because the game queue is full`);
}

function announceVoteResult(result: { option: { id: string; label: string; kind: PlacedObject["kind"] }; votes: number }): void {
  const object = placeObject(result.option.kind, "Hawker regulars", `${result.option.label} · community vote`, 0, 0);
  if (object) {
    const accepted = commandQueue.enqueue({ kind: "spawn", objects: [object], big: true });
    if (accepted) world.structures.push(object);
    else console.warn("The community vote build was dropped because the game queue is full");
  } else {
    commandQueue.enqueue({ kind: "toast", text: "The hawker centre could not place that build." });
  }
  const label = result.option.label;
  commandQueue.enqueue({ kind: "toast", text: `Chat voted for ${label}! (${result.votes} votes)` });
}

scheduler = new EventScheduler(
  scheduleConfig,
  announceScheduledEvent,
  announceVoteResult,
  broadcastWorld,
);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseClientEvent(value: unknown): NormalizedEvent | undefined {
  if (!isRecord(value) || typeof value.type !== "string" || typeof value.ts !== "number" || !Number.isFinite(value.ts) ||
      !isRecord(value.user) || typeof value.user.id !== "string" || typeof value.user.name !== "string") {
    return undefined;
  }
  const isEventType = (type: string): type is NormalizedEvent["type"] =>
    type === "join" || type === "like" || type === "chat" || type === "follow" ||
    type === "share" || type === "gift" || type === "subscribe" || type === "viewerCount";
  if (!isEventType(value.type)) return undefined;
  const event: NormalizedEvent = {
    type: value.type as NormalizedEvent["type"],
    ts: value.ts,
    user: { id: value.user.id, name: value.user.name },
  };
  if (typeof value.user.avatarUrl === "string") event.user.avatarUrl = value.user.avatarUrl;
  if (typeof value.count === "number" && Number.isFinite(value.count)) event.count = value.count;
  if (typeof value.text === "string") event.text = value.text;
  if (value.gift !== undefined) {
    if (!isRecord(value.gift) || typeof value.gift.name !== "string" ||
        typeof value.gift.diamonds !== "number" || !Number.isFinite(value.gift.diamonds)) {
      return undefined;
    }
    event.gift = {
      name: value.gift.name,
      diamonds: value.gift.diamonds,
      ...(typeof value.gift.streak === "number" ? { streak: value.gift.streak } : {}),
      ...(typeof value.gift.streakEnd === "boolean" ? { streakEnd: value.gift.streakEnd } : {}),
    };
  }
  return event;
}

webSocketServer.on("connection", (socket) => {
  socket.send(JSON.stringify({
    type: "snapshot",
    world,
    sourceStatus: `${eventSource.name} · ${sourceStatus}`,
    paused,
  }));
  socket.on("message", (rawMessage) => {
    try {
      const message: unknown = JSON.parse(rawMessage.toString());
      if (!isRecord(message)) return;
      if (message.type === "debug.event") {
        const event = parseClientEvent(message.event);
        if (!event) {
          console.warn("Ignoring malformed debug event");
          return;
        }
        liveEventQueue.enqueue(event);
      } else if (message.type === "debug.pause" && typeof message.paused === "boolean") {
        paused = message.paused;
        commandQueue.setPaused(paused);
        liveEventQueue.setPaused(paused);
        broadcast({ type: "status", paused });
      } else if (message.type === "debug.rush") {
        world.hawker.rushMeter = 0;
        const accepted = commandQueue.enqueue({
          kind: "hawker",
          action: "rush",
          durationSec: config.rushHour.durationSec,
        });
        if (!accepted) console.warn("The debug rush event was dropped because the game queue is full");
        broadcastWorld();
      } else if (message.type === "debug.skip") {
        commandQueue.skipCurrent();
        broadcast({ type: "game.skip" });
      }
    } catch (error) {
      console.warn("Ignoring malformed client message:", error);
    }
  });
});

const saveTimer = setInterval(() => {
  void saveWorld().catch(() => undefined);
}, 30_000);
saveTimer.unref();
const scheduleTimer = setInterval(() => scheduler?.tick(), 1_000);
scheduleTimer.unref();
scheduler.start();
broadcastWorld();
httpServer.listen(port, host, () => {
  console.log(`Midnight Hawker server listening on http://${host}:${port}`);
  console.log(`Event source: ${eventSource.name} (${sourceStatus})`);
  console.log(`Persistent world: ${worldFilePath}`);
});
eventSource.start((event) => liveEventQueue.enqueue(event), (status) => {
  sourceStatus = status;
  broadcast({ type: "source.status", sourceStatus: `${eventSource.name} · ${sourceStatus}` });
});

let reloadTimer: ReturnType<typeof setTimeout> | undefined;
const configWatcher = watch(configPath, () => {
  if (reloadTimer) clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => {
    try {
      config = loadRules();
      rules.updateConfig(config);
      world.terrain = config.terrain;
      const currentDistrictId = world.currentDistrictId;
      world.districts = config.districts.map((district) => ({
        ...district,
        unlocked: world.hearts >= district.unlockHearts,
      }));
      world.currentDistrictId =
        world.districts.find((district) => district.id === currentDistrictId && district.unlocked)?.id ??
        world.districts.find((district) => district.unlocked)?.id ??
        world.districts[0].id;
      updateDistrictProgress([]);
      updateHawkerProgress([]);
      eventSource.setIntervalMs?.(config.mockIntervalSec * 1000);
      for (const viewer of viewerProgress.values()) {
        viewer.rank = getViewerRank(viewer.lifetimeHearts, config.ranks);
      }
      commandQueue.updateSettings(
        config.maxEventQueue,
        config.queueStepMs,
        config.bigAnimationSec * 1000,
      );
      liveEventQueue.updateSettings(
        config.inboundEventQueue.capacity,
        config.inboundEventQueue.stepMs,
        config.inboundEventQueue.commentCooldownMs,
      );
      console.log("Gameplay rules reloaded");
    } catch (error) {
      console.error("Could not reload gameplay rules:", error);
    }
  }, 150);
});

let scheduleReloadTimer: ReturnType<typeof setTimeout> | undefined;
const scheduleWatcher = watch(schedulePath, () => {
  if (scheduleReloadTimer) clearTimeout(scheduleReloadTimer);
  scheduleReloadTimer = setTimeout(() => {
    try {
      scheduleConfig = loadScheduleConfig();
      scheduler?.updateConfig(scheduleConfig);
      broadcastWorld();
      console.log("Event schedule reloaded");
    } catch (error) {
      console.error("Could not reload event schedule:", error);
    }
  }, 150);
});

let shuttingDown = false;
async function shutdown(): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  eventSource.stop();
  configWatcher.close();
  scheduleWatcher.close();
  if (scheduleReloadTimer) clearTimeout(scheduleReloadTimer);
  clearInterval(saveTimer);
  clearInterval(scheduleTimer);
  scheduler?.stop();
  commandQueue.close();
  liveEventQueue.close();
  webSocketServer.close();
  try {
    await saveWorld();
  } catch {
    process.exitCode = 1;
  }
  httpServer.close(() => process.exit());
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
