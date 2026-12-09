import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { PlacedObject, WorldSnapshot } from "./events.js";

export type VoteBuildKind = PlacedObject["kind"];

export interface ScheduledEventDefinition {
  id: string;
  name: string;
  durationSec: number;
  weight: number;
}

export interface VoteOptionDefinition {
  id: string;
  label: string;
  kind: VoteBuildKind;
}

export interface ScheduleConfig {
  events: ScheduledEventDefinition[];
  intervalRangeSec: { min: number; max: number };
  vote: {
    intervalSec: number;
    durationSec: number;
    question: string;
    options: VoteOptionDefinition[];
  };
}

export interface VoteResult {
  option: VoteOptionDefinition;
  votes: number;
}

export type VoteResponse = "accepted" | "closed" | "invalid";

const serverDirectory = fileURLToPath(new URL("../", import.meta.url));
export const schedulePath = resolve(serverDirectory, "config", "schedule.json");

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

const buildKinds = new Set<VoteBuildKind>(["flower", "house", "decoration", "building", "landmark"]);

export function isScheduleConfig(value: unknown): value is ScheduleConfig {
  if (!isRecord(value) || !Array.isArray(value.events) || !isRecord(value.vote) ||
      !Array.isArray(value.vote.options) || !isRecord(value.intervalRangeSec) ||
      typeof value.vote.question !== "string" ||
      !isPositiveInteger(value.intervalRangeSec.min) || !isPositiveInteger(value.intervalRangeSec.max) ||
      value.intervalRangeSec.max < value.intervalRangeSec.min ||
      !isPositiveInteger(value.vote.intervalSec) || !isPositiveInteger(value.vote.durationSec)) {
    return false;
  }
  const eventIds = new Set<string>();
  const validEvents = value.events.every((entry) => {
    if (!isRecord(entry) || typeof entry.id !== "string" || !entry.id ||
        typeof entry.name !== "string" || !entry.name ||
    !isPositiveInteger(entry.durationSec) || !isPositiveInteger(entry.weight) ||
        eventIds.has(entry.id)) return false;
    eventIds.add(entry.id);
    return true;
  });
  const optionIds = new Set<string>();
  const validOptions = value.vote.options.every((entry) => {
    if (!isRecord(entry) || typeof entry.id !== "string" || !entry.id ||
        typeof entry.label !== "string" || !entry.label ||
        typeof entry.kind !== "string" || !buildKinds.has(entry.kind as VoteBuildKind) ||
        optionIds.has(entry.id)) return false;
    optionIds.add(entry.id);
    return true;
  });
  return value.events.length > 0 && value.vote.options.length >= 2 && validEvents && validOptions;
}

export function loadScheduleConfig(path = schedulePath): ScheduleConfig {
  const parsed: unknown = JSON.parse(readFileSync(path, "utf8"));
  if (!isScheduleConfig(parsed)) throw new Error(`Invalid event schedule in ${path}`);
  return parsed;
}

export class EventScheduler {
  private nextEventAt = 0;
  private activeEvent: { id: string; name: string; endsAt: number } | undefined;
  private nextVoteAt = 0;
  private voteOpenAt = 0;
  private voteClosesAt = 0;
  private votes = new Map<string, string>();
  private config: ScheduleConfig;
  private nextEvent: ScheduledEventDefinition | undefined;

  constructor(
    config: ScheduleConfig,
    private readonly onScheduledEvent: (event: ScheduledEventDefinition) => void,
    private readonly onVoteResult: (result: VoteResult) => void,
    private readonly onChange: () => void,
    private readonly random: () => number = Math.random,
  ) {
    this.config = config;
  }

  start(now = Date.now()): void {
    this.nextEvent = this.chooseEvent();
    this.nextEventAt = now + this.chooseInterval() * 1000;
    this.nextVoteAt = now + this.config.vote.intervalSec * 1000;
    this.tick(now);
  }

  stop(): void {
    this.activeEvent = undefined;
    this.voteOpenAt = 0;
    this.voteClosesAt = 0;
    this.votes.clear();
  }

  updateConfig(config: ScheduleConfig, now = Date.now()): void {
    this.config = config;
    this.start(now);
  }

  tick(now = Date.now()): void {
    let changed = false;
    if (this.activeEvent && now >= this.activeEvent.endsAt) {
      this.activeEvent = undefined;
      changed = true;
    }
    if (now >= this.nextEventAt) {
      const event = this.nextEvent ?? this.chooseEvent();
      this.activeEvent = { id: event.id, name: event.name, endsAt: now + event.durationSec * 1000 };
      this.onScheduledEvent(event);
      this.nextEvent = this.chooseEvent();
      this.nextEventAt = now + this.chooseInterval() * 1000;
      changed = true;
    }
    if (this.voteOpenAt === 0 && now >= this.nextVoteAt) {
      this.voteOpenAt = now;
      this.voteClosesAt = now + this.config.vote.durationSec * 1000;
      this.votes.clear();
      this.nextVoteAt = now + this.config.vote.intervalSec * 1000;
      changed = true;
    }
    if (this.voteOpenAt > 0 && now >= this.voteClosesAt) {
      const result = this.getVoteResult();
      this.voteOpenAt = 0;
      this.voteClosesAt = 0;
      this.votes.clear();
      if (result && result.votes > 0) this.onVoteResult(result);
      changed = true;
    }
    if (changed) this.onChange();
  }

  submitVote(userId: string, optionId: string, now = Date.now()): VoteResponse {
    if (this.voteOpenAt === 0 || now >= this.voteClosesAt) return "closed";
    if (!this.config.vote.options.some((option) => option.id.toLocaleLowerCase() === optionId.toLocaleLowerCase())) {
      return "invalid";
    }
    const option = this.config.vote.options.find((entry) => entry.id.toLocaleLowerCase() === optionId.toLocaleLowerCase())!;
    this.votes.set(userId, option.id);
    this.onChange();
    return "accepted";
  }

  snapshot(): Pick<WorldSnapshot, "nextScheduledEvent" | "activeScheduledEvent" | "vote"> {
    const next = this.nextEvent ?? this.config.events[0];
    if (!next) throw new Error("The event schedule has no events.");
    const vote = this.voteOpenAt > 0
      ? {
          question: this.config.vote.question,
          opensAt: this.voteOpenAt,
          closesAt: this.voteClosesAt,
          options: this.config.vote.options.map((option) => ({
            id: option.id,
            label: option.label,
            votes: [...this.votes.values()].filter((id) => id === option.id).length,
          })),
        }
      : undefined;
    return {
      nextScheduledEvent: { id: next.id, name: next.name, startsAt: this.nextEventAt },
      ...(this.activeEvent ? { activeScheduledEvent: { ...this.activeEvent } } : {}),
      ...(vote ? { vote } : {}),
    };
  }

  private getVoteResult(): VoteResult | undefined {
    const counts = new Map<string, number>();
    for (const id of this.votes.values()) counts.set(id, (counts.get(id) ?? 0) + 1);
    let winner: VoteOptionDefinition | undefined;
    let highest = 0;
    for (const option of this.config.vote.options) {
      const votes = counts.get(option.id) ?? 0;
      if (votes > highest) {
        winner = option;
        highest = votes;
      }
    }
    return winner ? { option: winner, votes: highest } : undefined;
  }

  private chooseEvent(): ScheduledEventDefinition {
    const total = this.config.events.reduce((sum, event) => sum + event.weight, 0);
    let choice = this.random() * total;
    for (const event of this.config.events) {
      choice -= event.weight;
      if (choice < 0) return event;
    }
    const last = this.config.events[this.config.events.length - 1];
    if (!last) throw new Error("The event schedule has no events.");
    return last;
  }

  private chooseInterval(): number {
    const { min, max } = this.config.intervalRangeSec;
    return min + Math.floor(this.random() * (max - min + 1));
  }
}
