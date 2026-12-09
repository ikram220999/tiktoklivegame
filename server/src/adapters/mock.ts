import type { EventSource, EventType, NormalizedEvent } from "../events.js";

const sampleUsers = [
  { id: "mossy-mila", name: "MossyMila" },
  { id: "peachy-pip", name: "PeachyPip" },
  { id: "cloud-garden", name: "CloudGarden" },
  { id: "tiny-fern", name: "TinyFern" },
];

export class MockEventSource implements EventSource {
  readonly name = "mock";
  private interval: ReturnType<typeof setInterval> | undefined;
  private eventIndex = 0;
  private emitEvent: ((event: NormalizedEvent) => void) | undefined;
  private readonly eventTypes: EventType[] = ["join", "like", "chat", "follow", "share", "gift"];

  constructor(private intervalMs: number) {}

  start(onEvent: (event: NormalizedEvent) => void, onStatus?: (status: string) => void): void {
    this.emitEvent = onEvent;
    this.interval = setInterval(() => this.emitNext(), this.intervalMs);
    onStatus?.("connected");
  }

  stop(): void {
    if (this.interval) clearInterval(this.interval);
    this.interval = undefined;
    this.emitEvent = undefined;
  }

  setIntervalMs(intervalMs: number): void {
    this.intervalMs = intervalMs;
    if (this.emitEvent) {
      if (this.interval) clearInterval(this.interval);
      this.interval = setInterval(() => this.emitNext(), this.intervalMs);
    }
  }

  emit(event: NormalizedEvent): void {
    this.emitEvent?.(event);
  }

  private emitNext(): void {
    const type = this.eventTypes[this.eventIndex % this.eventTypes.length];
    const user = sampleUsers[this.eventIndex % sampleUsers.length];
    this.eventIndex += 1;
    this.emit({
      type,
      user,
      ts: Date.now(),
      ...(type === "like" ? { count: 10 } : {}),
      ...(type === "chat" ? { text: "!hello" } : {}),
      ...(type === "gift" ? { gift: { name: "Rose", diamonds: 1, streak: 1, streakEnd: true } } : {}),
    });
  }
}
