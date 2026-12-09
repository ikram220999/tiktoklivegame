import type { DishId, DistrictState, GameCommand, NormalizedEvent, PlacedObject, TerrainSettings } from "./events.js";
import type { HawkerStallId } from "./events.js";

export type ChatAction = "wave" | "water" | "plantFlower" | "showStats";
export type GiftAction = "decoration" | "unlockStall" | "bigEvent";
export type StructureKind = PlacedObject["kind"];

export interface RulesConfig {
  mockIntervalSec: number;
  goalHearts: number;
  maxStructures: number;
  maxEventQueue: number;
  inboundEventQueue: { capacity: number; stepMs: number; commentCooldownMs: number };
  likesPerSecond: number;
  queueStepMs: number;
  bigAnimationSec: number;
  waterBuffSec: number;
  waterLikeMultiplier: number;
  like: { per: number; action: "growPlant"; hearts: number };
  likeBurst: { threshold: number; windowSec: number; action: "bloomBurst" };
  follow: { action: "buildTable"; hearts: number; oncePerUser: boolean };
  share: { action: "bringFriends"; hearts: number };
  rushHour: { likeThreshold: number; durationSec: number };
  progression: {
    levelThresholds: number[];
    stalls: Array<{ id: HawkerStallId; unlockLevel: number }>;
    decorations: string[];
    bigGiftEvents: Array<{ id: string; weight: number }>;
  };
  chatHearts: number;
  dishKeywords: Record<DishId, string[]>;
  ranks: Array<{ name: string; hearts: number }>;
  chat: Record<string, { action: ChatAction; cooldownSec: number }>;
  giftTiers: Array<{
    minDiamonds: number;
    action: GiftAction;
    hearts: number;
    cameraFlyover?: boolean;
    buffSec?: number;
  }>;
  blockedNames: string[];
  layout: { centerX: number; centerZ: number; plotRadius: number };
  terrain: TerrainSettings;
  districts: Array<Omit<DistrictState, "unlocked">>;
}

export interface RuleOutcome {
  hearts: number;
  acceptedLikes: number;
  commands: GameCommand[];
}

type PlaceObject = (kind: StructureKind, owner: string, name: string, index: number) => PlacedObject | undefined;

export function selectGiftTier(tiers: RulesConfig["giftTiers"], diamonds: number): RulesConfig["giftTiers"][number] | undefined {
  return [...tiers]
    .filter((tier) => diamonds >= tier.minDiamonds)
    .sort((left, right) => right.minDiamonds - left.minDiamonds)[0];
}

export function isAllowedName(name: string, blockedNames: string[]): boolean {
  const normalized = name.toLocaleLowerCase();
  return !blockedNames.some((word) => word.trim() && normalized.includes(word.toLocaleLowerCase()));
}

export function getViewerRank(hearts: number, ranks: RulesConfig["ranks"]): string {
  return [...ranks].reverse().find((rank) => hearts >= rank.hearts)?.name ?? ranks[0].name;
}

export class RulesEngine {
  private readonly followedUsers = new Set<string>();
  private readonly cooldowns = new Map<string, number>();
  private readonly likesBySecond = new Map<string, number>();
  private readonly likeTimes: number[] = [];
  private likeCarry = 0;
  private lastBurstAt = Number.NEGATIVE_INFINITY;
  private wateredUntil = 0;

  constructor(private config: RulesConfig) {}

  updateConfig(config: RulesConfig): void {
    this.config = config;
  }

  restoreFollowedUsers(userIds: Iterable<string>): void {
    for (const userId of userIds) this.followedUsers.add(userId);
  }

  get settings(): RulesConfig {
    return this.config;
  }

  process(event: NormalizedEvent, placeObject: PlaceObject): RuleOutcome {
    const outcome: RuleOutcome = { hearts: 0, acceptedLikes: 0, commands: [] };
    const userId = event.user.id;
    const name = isAllowedName(event.user.name, this.config.blockedNames) ? event.user.name : "Hawker customer";
    const makeSpawn = (
      kind: StructureKind,
      objectName: string,
      count = 1,
      big = false,
      flyover = false,
    ): void => {
      const objects: PlacedObject[] = [];
      for (let index = 0; index < count; index += 1) {
        const placed = placeObject(kind, name, objectName, index);
        if (placed) objects.push(placed);
      }
      if (objects.length) outcome.commands.push({ kind: "spawn", objects, big, flyover });
    };

    switch (event.type) {
      case "join":
        outcome.commands.push({ kind: "effect", effect: "wave", user: name });
        break;
      case "like": {
        const second = Math.floor(event.ts / 1000);
        const alreadyCounted = this.likesBySecond.get(String(second)) ?? 0;
        const accepted = Math.min(Math.max(0, Math.floor(event.count ?? 1)), Math.max(0, this.config.likesPerSecond - alreadyCounted));
        if (!accepted) break;
        this.likesBySecond.clear();
        this.likesBySecond.set(String(second), alreadyCounted + accepted);
        outcome.acceptedLikes = accepted;
        this.likeCarry += accepted;
        this.likeTimes.push(...Array(accepted).fill(event.ts));
        const growthBuff = event.ts < this.wateredUntil ? this.config.waterLikeMultiplier : 1;
        const threshold = Math.max(1, Math.ceil(this.config.like.per / growthBuff));
        const growths = Math.floor(this.likeCarry / threshold);
        this.likeCarry %= threshold;
        if (growths) outcome.hearts += growths * this.config.like.hearts;
        const windowStart = event.ts - this.config.likeBurst.windowSec * 1000;
        while (this.likeTimes.length && this.likeTimes[0] < windowStart) this.likeTimes.shift();
        if (
          this.likeTimes.length >= this.config.likeBurst.threshold &&
          event.ts - this.lastBurstAt >= this.config.likeBurst.windowSec * 1000
        ) {
          this.lastBurstAt = event.ts;
          outcome.commands.push({ kind: "effect", effect: "bloomBurst", big: true });
        }
        break;
      }
      case "chat": {
        outcome.hearts += this.config.chatHearts;
        const command = event.text?.trim().toLocaleLowerCase().split(/\s+/, 1)[0];
        const rule = command ? this.config.chat[command] : undefined;
        if (!rule) break;
        const cooldownKey = `${userId}:${command}`;
        const expiresAt = this.cooldowns.get(cooldownKey) ?? 0;
        if (event.ts < expiresAt) break;
        this.cooldowns.set(cooldownKey, event.ts + rule.cooldownSec * 1000);
        switch (rule.action) {
          case "wave":
            outcome.commands.push({ kind: "effect", effect: "wave", user: name });
            break;
          case "water":
            this.wateredUntil = event.ts + this.config.waterBuffSec * 1000;
            outcome.commands.push({ kind: "effect", effect: "water", user: name });
            break;
          case "plantFlower":
            makeSpawn("flower", `${name}'s flower`);
            break;
          case "showStats":
            outcome.commands.push({ kind: "toast", text: "Island stats are on their way!" });
            break;
        }
        break;
      }
      case "follow":
        if (this.config.follow.oncePerUser && this.followedUsers.has(userId)) break;
        this.followedUsers.add(userId);
        outcome.hearts += this.config.follow.hearts;
        break;
      case "share":
        outcome.hearts += this.config.share.hearts;
        outcome.commands.push({ kind: "hawker", action: "share", user: name });
        break;
      case "gift": {
        const gift = event.gift;
        if (!gift) break;
        const streak = Math.max(1, Math.floor(gift.streak ?? 1));
        if (gift.streakEnd === false) {
          outcome.commands.push({ kind: "combo", user: name, count: streak });
          break;
        }
        const tier = selectGiftTier(this.config.giftTiers, gift.diamonds * streak);
        if (!tier) break;
        outcome.hearts += tier.hearts;
        break;
      }
      case "subscribe":
      case "viewerCount":
        break;
    }

    return outcome;
  }
}
