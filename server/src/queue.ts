import type { GameCommand } from "./events.js";

export class GameCommandQueue {
  private readonly pending: GameCommand[] = [];
  private active = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private paused = false;
  private capacity: number;
  private stepMs: number;
  private bigAnimationMs: number;
  dropped = 0;
  merged = 0;

  constructor(
    capacity: number,
    private readonly emit: (command: GameCommand) => void,
    stepMs: number,
    bigAnimationMs: number,
    private readonly autoStart = true,
  ) {
    this.capacity = capacity;
    this.stepMs = stepMs;
    this.bigAnimationMs = bigAnimationMs;
  }

  enqueue(command: GameCommand): boolean {
    if (command.kind === "combo") {
      this.emit(command);
      return true;
    }
    if (command.kind === "spawn" && command.objects.every((object) => object.kind === "flower")) {
      const existing = this.pending.find(
        (queued) => queued.kind === "spawn" && queued.objects.every((object) => object.kind === "flower"),
      );
      if (existing?.kind === "spawn") {
        existing.objects.push(...command.objects);
        this.merged += 1;
        return true;
      }
    }
    if (this.pending.length >= this.capacity) {
      this.dropped += 1;
      return false;
    }
    this.pending.push(command);
    if (this.autoStart) this.pump();
    return true;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused && this.autoStart) this.pump();
  }

  updateSettings(capacity: number, stepMs: number, bigAnimationMs: number): void {
    this.capacity = capacity;
    this.stepMs = stepMs;
    this.bigAnimationMs = bigAnimationMs;
    while (this.pending.length > this.capacity) {
      this.pending.pop();
      this.dropped += 1;
    }
  }

  skipCurrent(): void {
    if (!this.active) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
    this.active = false;
    if (this.autoStart) this.pump();
  }

  takeNext(): GameCommand | undefined {
    return this.pending.shift();
  }

  get queuedCount(): number {
    return this.pending.length;
  }

  close(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
  }

  private pump(): void {
    if (this.paused || this.active) return;
    const command = this.pending.shift();
    if (!command) return;
    this.active = true;
    this.emit(command);
    const isBigHawkerAction = command.kind === "hawker" &&
      ["rush", "buildTable", "unlockStall", "bigEvent"].includes(command.action);
    const isBig = command.kind === "hawker"
      ? isBigHawkerAction
      : command.kind !== "combo" && command.big === true;
    const duration = isBig ? this.bigAnimationMs : this.stepMs;
    this.timer = setTimeout(() => {
      this.active = false;
      this.timer = undefined;
      this.pump();
    }, duration);
  }
}
