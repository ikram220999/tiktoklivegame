import assert from "node:assert/strict";
import test from "node:test";
import type { GameCommand } from "./events.js";
import { GameCommandQueue } from "./queue.js";

test("queue coalesces flower spawns and caps pending commands", () => {
  const emitted: GameCommand[] = [];
  const queue = new GameCommandQueue(2, (command) => emitted.push(command), 1, 1, false);
  assert.equal(queue.enqueue({ kind: "combo", user: "Sunny", count: 2 }), true);
  assert.equal(queue.queuedCount, 0);
  assert.equal(emitted[0]?.kind, "combo");
  const flower = (id: string): GameCommand => ({
    kind: "spawn",
    objects: [{ id, kind: "flower", name: "Garden", owner: "Sunny", districtId: "camp-beach", position: { x: 0, z: 0 } }],
  });
  assert.equal(queue.enqueue(flower("one")), true);
  assert.equal(queue.enqueue(flower("two")), true);
  assert.equal(queue.merged, 1);
  assert.equal(queue.queuedCount, 1);

  assert.equal(queue.enqueue({ kind: "toast", text: "hello" }), true);
  assert.equal(queue.enqueue({ kind: "toast", text: "over capacity" }), false);
  assert.equal(queue.dropped, 1);
  assert.equal(queue.takeNext()?.kind, "spawn");
  assert.equal(queue.takeNext()?.kind, "toast");
  queue.close();
});

test("queue runs only one cinematic command at a time and can skip it", () => {
  const emitted: GameCommand[] = [];
  const queue = new GameCommandQueue(4, (command) => emitted.push(command), 1, 10_000);
  queue.enqueue({ kind: "toast", text: "first", big: true });
  queue.enqueue({ kind: "toast", text: "second", big: true });
  assert.equal(emitted.length, 1);
  queue.skipCurrent();
  assert.equal(emitted.length, 2);
  queue.close();
});
