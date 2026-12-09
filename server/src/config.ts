import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { dishIds, hawkerStallIds } from "./events.js";
import type { RulesConfig } from "./rules.js";

const serverDirectory = fileURLToPath(new URL("../", import.meta.url));
const configPath = resolve(serverDirectory, "config", "rules.json");

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isDistrictDefinition(value: unknown): value is RulesConfig["districts"][number] {
  const themes = ["beach", "meadow", "forest", "village", "farm", "lake", "mountain", "sky"];
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.theme === "string" &&
    themes.includes(value.theme) &&
    isFiniteNumber(value.centerX) &&
    isFiniteNumber(value.centerZ) &&
    isNumber(value.unlockHearts) &&
    isNumber(value.elevation);
}

function isRankDefinition(value: unknown): value is RulesConfig["ranks"][number] {
  return isRecord(value) && typeof value.name === "string" && value.name.length > 0 && isNumber(value.hearts);
}

function isWeightedItem(value: unknown): value is { id: string; weight: number } {
  return isRecord(value) && typeof value.id === "string" && value.id.length > 0 &&
    typeof value.weight === "number" && Number.isFinite(value.weight) && value.weight > 0;
}

function isRulesConfig(value: unknown): value is RulesConfig {
  if (!isRecord(value) || !isRecord(value.inboundEventQueue) ||
      !isRecord(value.like) || !isRecord(value.likeBurst) ||
      !isRecord(value.follow) || !isRecord(value.share) || !isRecord(value.rushHour) ||
      !isRecord(value.progression) || !isRecord(value.chat) ||
      !isRecord(value.dishKeywords) || !isRecord(value.layout) || !isRecord(value.terrain) ||
      !Array.isArray(value.ranks) || !Array.isArray(value.districts) ||
      !Array.isArray(value.giftTiers) || !Array.isArray(value.blockedNames) ||
      !Array.isArray(value.progression.levelThresholds) || !Array.isArray(value.progression.stalls) ||
      !Array.isArray(value.progression.decorations) || !Array.isArray(value.progression.bigGiftEvents)) {
    return false;
  }
  const dishKeywords = value.dishKeywords;
  if (!isRecord(dishKeywords) || Object.keys(dishKeywords).length !== dishIds.length ||
      !dishIds.every((dish) => {
        const keywords = dishKeywords[dish];
        return Array.isArray(keywords) && keywords.length > 0 &&
          keywords.every((keyword) => typeof keyword === "string" && keyword.trim().length > 0);
      })) return false;
  const numbers = [
    value.mockIntervalSec, value.goalHearts, value.maxStructures, value.maxEventQueue,
    value.inboundEventQueue.capacity, value.inboundEventQueue.stepMs, value.inboundEventQueue.commentCooldownMs,
    value.likesPerSecond, value.queueStepMs, value.bigAnimationSec, value.waterBuffSec,
    value.waterLikeMultiplier, value.chatHearts, value.like.per, value.like.hearts,
    value.likeBurst.threshold, value.likeBurst.windowSec, value.follow.hearts,
    value.share.hearts, value.rushHour.likeThreshold, value.rushHour.durationSec, value.layout.centerX, value.layout.centerZ,
    value.layout.plotRadius,
    value.terrain.tilesPerSide, value.terrain.tileSize, value.terrain.islandRadius,
    value.terrain.seaLevel, value.terrain.districtRadius, value.terrain.districtRiseSec,
    value.terrain.dayNightCycleSec, value.terrain.autoTourDwellSec,
    value.terrain.propCullDistance, value.terrain.terrainRoughness,
  ];
  if (!numbers.every(isFiniteNumber) || value.like.action !== "growPlant" ||
      value.likeBurst.action !== "bloomBurst" || value.follow.action !== "buildTable" ||
      value.share.action !== "bringFriends" || typeof value.follow.oncePerUser !== "boolean" ||
      !value.blockedNames.every((name) => typeof name === "string")) {
    return false;
  }
  const positiveNumbers = [
    value.mockIntervalSec, value.goalHearts, value.maxStructures, value.maxEventQueue,
    value.inboundEventQueue.capacity, value.inboundEventQueue.stepMs,
    value.likesPerSecond, value.bigAnimationSec, value.waterLikeMultiplier,
    value.like.per, value.likeBurst.threshold, value.likeBurst.windowSec,
    value.rushHour.likeThreshold, value.rushHour.durationSec,
    value.terrain.tilesPerSide, value.terrain.tileSize, value.terrain.islandRadius,
    value.terrain.districtRadius, value.terrain.dayNightCycleSec, value.terrain.autoTourDwellSec,
  ];
  if (!positiveNumbers.every((number) => typeof number === "number" && number > 0)) return false;
  if (!value.ranks.every(isRankDefinition)) return false;
  const levelThresholds = value.progression.levelThresholds;
  if (
    levelThresholds.length < 2 ||
    !levelThresholds.every(isNumber) ||
    levelThresholds[0] !== 0 ||
    !levelThresholds.every((threshold, index) => index === 0 || threshold > levelThresholds[index - 1])
  ) return false;
  const stallIds = new Set<string>();
  if (!value.progression.stalls.every((stall) =>
    isRecord(stall) &&
    typeof stall.id === "string" &&
    hawkerStallIds.includes(stall.id as typeof hawkerStallIds[number]) &&
    isNumber(stall.unlockLevel) &&
    Number.isSafeInteger(stall.unlockLevel) &&
    stall.unlockLevel > 1 &&
    stall.unlockLevel < levelThresholds.length &&
    !stallIds.has(stall.id) &&
    Boolean(stallIds.add(stall.id)),
  )) return false;
  if (
    !value.progression.decorations.length ||
    !value.progression.decorations.every((decoration) => typeof decoration === "string" && decoration.length > 0) ||
    new Set(value.progression.decorations).size !== value.progression.decorations.length ||
    !value.progression.bigGiftEvents.length ||
    !value.progression.bigGiftEvents.every(isWeightedItem) ||
    new Set(value.progression.bigGiftEvents.map((event) => event.id)).size !== value.progression.bigGiftEvents.length
  ) return false;
  const ranks = value.ranks;
  if (ranks.length === 0 || ranks[0].hearts !== 0 ||
      !ranks.every((rank, index) => index === 0 || rank.hearts > ranks[index - 1].hearts)) {
    return false;
  }
  const validChatActions = new Set(["wave", "water", "plantFlower", "showStats"]);
  for (const [command, rule] of Object.entries(value.chat)) {
    if (!command.startsWith("!") || !isRecord(rule) || !validChatActions.has(String(rule.action)) ||
        !isNumber(rule.cooldownSec)) return false;
  }
  const districtIds = new Set<string>();
  if (!value.districts.every(isDistrictDefinition)) return false;
  const districts = value.districts;
  for (const district of districts) {
    if (districtIds.has(district.id)) return false;
    districtIds.add(district.id);
  }
  if (districtIds.size !== 8 ||
      districts[0]?.unlockHearts !== 0 ||
      !districts.every((district, index) =>
        index === 0 || district.unlockHearts >= districts[index - 1].unlockHearts,
      )) return false;
  return value.giftTiers.every((tier) =>
    isRecord(tier) &&
    isNumber(tier.minDiamonds) &&
    isNumber(tier.hearts) &&
    ["decoration", "unlockStall", "bigEvent"].includes(String(tier.action)) &&
    (tier.cameraFlyover === undefined || typeof tier.cameraFlyover === "boolean") &&
    (tier.buffSec === undefined || isNumber(tier.buffSec)),
  );
}

export function loadRules(): RulesConfig {
  const parsed: unknown = JSON.parse(readFileSync(configPath, "utf8"));
  if (!isRulesConfig(parsed)) throw new Error(`Invalid gameplay rules in ${configPath}`);
  return parsed;
}

export { configPath };
