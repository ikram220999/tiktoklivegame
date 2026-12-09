import type { NormalizedEvent } from "./events.js";

type QueuedEvent = { event: NormalizedEvent; order: number };

const priorities: Record<NormalizedEvent["type"], number> = {
  gift: 0,
  share: 1,
  follow: 2,
  chat: 3,
  join: 4,
  subscribe: 4,
  viewerCount: 5,
  like: 6,
};

export class LiveEventQueue {
  private readonly pending: QueuedEvent[] = [];
  private readonly lastCommentAt = new Map<string, number>();
  private timer: ReturnType<typeof setInterval> | undefined;
  private order = 0;
  private capacity: number;
  private stepMs: number;
  private commentCooldownMs: number;
  private paused = false;
  dropped = 0;
  rateLimited = 0;
  mergedLikes = 0;

  constructor(
    capacity: number,
    stepMs: number,
    commentCooldownMs: number,
    private readonly process: (event: NormalizedEvent) => void,
    autoStart = true,
  ) {
    this.capacity = capacity;
    this.stepMs = stepMs;
    this.commentCooldownMs = commentCooldownMs;
    if (autoStart) this.start();
  }

  enqueue(input: NormalizedEvent): boolean {
    const event: NormalizedEvent = { ...input, user: { ...input.user } };
    if (event.type === "chat") {
      const previous = this.lastCommentAt.get(event.user.id);
      if (previous !== undefined && event.ts - previous < this.commentCooldownMs) {
        this.rateLimited += 1;
        return false;
      }
      this.lastCommentAt.set(event.user.id, event.ts);
      this.pruneCommentHistory(event.ts);
    }

    if (event.type === "like") {
      const second = Math.floor(event.ts / 1000);
      const existing = this.pending.find(
        ({ event: queued }) =>
          queued.type === "like" &&
          queued.user.id === event.user.id &&
          Math.floor(queued.ts / 1000) === second,
      );
      if (existing?.event.type === "like") {
        existing.event.count = Math.max(0, Math.floor(existing.event.count ?? 1)) +
          Math.max(0, Math.floor(event.count ?? 1));
        existing.event.ts = Math.max(existing.event.ts, event.ts);
        this.mergedLikes += 1;
        return true;
      }
    }

    if (this.pending.length >= this.capacity) {
      const lowestPriority = this.pending.reduce(
        (worst, queued) => Math.max(worst, priorities[queued.event.type]),
        -1,
      );
      if (priorities[event.type] >= lowestPriority) {
        this.dropped += 1;
        return false;
      }
      let lowestIndex = -1;
      for (let index = this.pending.length - 1; index >= 0; index -= 1) {
        if (this.pending[index] && priorities[this.pending[index].event.type] === lowestPriority) {
          lowestIndex = index;
          break;
        }
      }
      if (lowestIndex < 0) {
        this.dropped += 1;
        return false;
      }
      this.pending.splice(lowestIndex, 1);
      this.dropped += 1;
    }

    this.pending.push({ event, order: this.order++ });
    return true;
  }

  takeNext(): NormalizedEvent | undefined {
    let bestIndex = -1;
    for (let index = 0; index < this.pending.length; index += 1) {
      const queued = this.pending[index];
      if (!queued) continue;
      if (bestIndex < 0) {
        bestIndex = index;
        continue;
      }
      const best = this.pending[bestIndex];
      if (
        best &&
        (priorities[queued.event.type] < priorities[best.event.type] ||
          (priorities[queued.event.type] === priorities[best.event.type] && queued.order < best.order))
      ) {
        bestIndex = index;
      }
    }
    if (bestIndex < 0) return undefined;
    return this.pending.splice(bestIndex, 1)[0]?.event;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  updateSettings(capacity: number, stepMs: number, commentCooldownMs: number): void {
    this.capacity = capacity;
    this.stepMs = stepMs;
    this.commentCooldownMs = commentCooldownMs;
    while (this.pending.length > this.capacity) {
      let lowestIndex = -1;
      for (let index = 0; index < this.pending.length; index += 1) {
        const queued = this.pending[index];
        const currentLowest = lowestIndex >= 0 ? this.pending[lowestIndex] : undefined;
        if (queued && (!currentLowest || priorities[queued.event.type] >= priorities[currentLowest.event.type])) {
          lowestIndex = index;
        }
      }
      if (lowestIndex < 0) break;
      this.pending.splice(lowestIndex, 1);
      this.dropped += 1;
    }
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
      this.start();
    }
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      if (this.paused) return;
      const event = this.takeNext();
      if (event) this.process(event);
    }, this.stepMs);
    this.timer.unref?.();
  }

  close(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  get queuedCount(): number {
    return this.pending.length;
  }

  private pruneCommentHistory(now: number): void {
    if (this.lastCommentAt.size < 2_000) return;
    for (const [userId, timestamp] of this.lastCommentAt) {
      if (now - timestamp > 60_000) this.lastCommentAt.delete(userId);
    }
  }
}
