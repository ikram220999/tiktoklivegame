import assert from "node:assert/strict";
import test from "node:test";
import type { NormalizedEvent } from "./events.js";
import { LiveEventQueue } from "./live-queue.js";

function event(type: NormalizedEvent["type"], ts: number, userId: string = type): NormalizedEvent {
  return { type, ts, user: { id: userId, name: userId } };
}

test("live events are processed by priority while preserving order within a priority", () => {
  const queue = new LiveEventQueue(8, 10, 1_000, () => {}, false);
  queue.enqueue(event("like", 1_000));
  queue.enqueue(event("chat", 1_001));
  queue.enqueue(event("follow", 1_002));
  queue.enqueue(event("share", 1_003));
  queue.enqueue(event("gift", 1_004));

  assert.deepEqual(
    Array.from({ length: 5 }, () => queue.takeNext()?.type),
    ["gift", "share", "follow", "chat", "like"],
  );
  queue.close();
});

test("like bursts coalesce and comments are rate-limited per viewer", () => {
  const queue = new LiveEventQueue(8, 10, 1_000, () => {}, false);
  queue.enqueue({ ...event("like", 1_100, "viewer"), count: 4 });
  queue.enqueue({ ...event("like", 1_900, "viewer"), count: 7 });
  assert.equal(queue.queuedCount, 1);
  assert.equal(queue.mergedLikes, 1);
  assert.equal(queue.takeNext()?.count, 11);

  assert.equal(queue.enqueue(event("chat", 2_000, "viewer")), true);
  assert.equal(queue.enqueue(event("chat", 2_500, "viewer")), false);
  assert.equal(queue.enqueue(event("chat", 3_000, "viewer")), true);
  assert.equal(queue.rateLimited, 1);
  queue.close();
});

test("high-priority events displace likes when the queue is full", () => {
  const queue = new LiveEventQueue(2, 10, 1_000, () => {}, false);
  queue.enqueue(event("like", 1_000, "like-a"));
  queue.enqueue(event("chat", 1_001, "chat-a"));
  assert.equal(queue.enqueue(event("gift", 1_002, "gift-a")), true);
  assert.equal(queue.dropped, 1);
  assert.deepEqual(
    [queue.takeNext()?.type, queue.takeNext()?.type],
    ["gift", "chat"],
  );
  queue.close();
});
