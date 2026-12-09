import assert from "node:assert/strict";
import test from "node:test";
import { EventScheduler, loadScheduleConfig, type ScheduleConfig, type ScheduledEventDefinition, type VoteResult } from "./schedule.js";

const config: ScheduleConfig = {
  intervalRangeSec: { min: 5, max: 10 },
  events: [
    { id: "rain", name: "Rain picks up", durationSec: 2, weight: 1 },
  ],
  vote: {
    intervalSec: 10,
    durationSec: 3,
    question: "What should we build?",
    options: [
      { id: "A", label: "Flower garden", kind: "flower" },
      { id: "B", label: "Cozy cottage", kind: "house" },
    ],
  },
};

test("scheduler opens votes, allows vote changes, and builds the winner", () => {
  const scheduled: ScheduledEventDefinition[] = [];
  const results: VoteResult[] = [];
  const scheduler = new EventScheduler(config, (event) => scheduled.push(event), (result) => results.push(result), () => {}, () => 0);

  scheduler.start(1_000);
  assert.equal(scheduler.snapshot().nextScheduledEvent?.startsAt, 6_000);
  scheduler.tick(6_000);
  assert.equal(scheduled[0].id, "rain");

  scheduler.tick(11_000);
  assert.equal(scheduler.submitVote("viewer-1", "A", 11_001), "accepted");
  assert.equal(scheduler.submitVote("viewer-1", "B", 11_002), "accepted");
  assert.equal(scheduler.submitVote("viewer-2", "b", 11_003), "accepted");
  assert.deepEqual(scheduler.snapshot().vote?.options.map((option) => option.votes), [0, 2]);

  scheduler.tick(14_000);
  assert.equal(scheduler.snapshot().vote, undefined);
  assert.deepEqual(results.map((result) => [result.option.id, result.votes]), [["B", 2]]);
});

test("scheduler rejects invalid and closed votes", () => {
  const scheduler = new EventScheduler(config, () => {}, () => {}, () => {}, () => 0);
  scheduler.start(0);
  assert.equal(scheduler.submitVote("viewer-1", "A", 1), "closed");
  scheduler.tick(10_000);
  assert.equal(scheduler.submitVote("viewer-1", "C", 10_001), "invalid");
});

test("configured random events use weighted timing between one and two minutes", () => {
  const configured = loadScheduleConfig();
  assert.deepEqual(configured.intervalRangeSec, { min: 60, max: 120 });
  assert.ok(configured.events.every((event) => event.weight > 0));
});
