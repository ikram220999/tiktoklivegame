import { ControlEvent, TikTokLiveConnection, WebcastEvent } from "tiktok-live-connector";
import type { ClientEventMap } from "tiktok-live-connector";
import type { EventSource, NormalizedEvent } from "../events.js";

type ConnectorEventName =
  | typeof ControlEvent.CONNECTED
  | typeof ControlEvent.DISCONNECTED
  | typeof ControlEvent.ERROR
  | typeof WebcastEvent.CHAT
  | typeof WebcastEvent.MEMBER
  | typeof WebcastEvent.LIKE
  | typeof WebcastEvent.FOLLOW
  | typeof WebcastEvent.SHARE
  | typeof WebcastEvent.GIFT
  | typeof WebcastEvent.SUB_NOTIFY
  | typeof WebcastEvent.ROOM_USER
  | typeof WebcastEvent.STREAM_END;
type ConnectorEventMap = Pick<ClientEventMap, ConnectorEventName>;
type ConnectorEmitter = {
  on<K extends ConnectorEventName>(event: K, listener: ConnectorEventMap[K]): unknown;
};

interface TikTokUserLike {
  id?: string;
  displayId?: string;
  nickname?: string;
  avatarMedium?: { urlList?: string[] } | undefined;
}

function normalizedUser(user: TikTokUserLike | undefined): NormalizedEvent["user"] | undefined {
  if (!user) return undefined;
  const id = user.id || user.displayId;
  const name = user.nickname || user.displayId;
  if (!id || !name) return undefined;
  const avatarUrl = user.avatarMedium?.urlList?.[0];
  return { id, name, ...(avatarUrl ? { avatarUrl } : {}) };
}

export class TikTokEventSource implements EventSource {
  readonly name = "TikTok LIVE";
  private connection: TikTokLiveConnection | undefined;
  private onEvent: ((event: NormalizedEvent) => void) | undefined;
  private onStatus: ((status: string) => void) | undefined;
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  private reconnectDelayMs = 1_000;
  private stopped = true;
  private connectionGeneration = 0;

  constructor(private readonly username: string) {}

  start(onEvent: (event: NormalizedEvent) => void, onStatus?: (status: string) => void): void {
    if (!this.stopped) return;
    this.onEvent = onEvent;
    this.onStatus = onStatus;
    this.stopped = false;
    void this.connect();
  }

  stop(): void {
    this.stopped = true;
    this.connectionGeneration += 1;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = undefined;
    const connection = this.connection;
    this.connection = undefined;
    this.onStatus?.("disconnected");
    if (connection) void connection.disconnect().catch((error: unknown) => {
      console.error("TikTok disconnect failed:", error);
    });
  }

  private async connect(): Promise<void> {
    if (this.stopped) return;
    const generation = ++this.connectionGeneration;
    this.onStatus?.("connecting");
    const connection = new TikTokLiveConnection(this.username, { processInitialData: false });
    this.connection = connection;
    // The connector's declaration hides its event-emitter mixin on the public class type.
    const client = connection as TikTokLiveConnection & ConnectorEmitter;
    client.on(ControlEvent.CONNECTED, () => {
      if (this.stopped || generation !== this.connectionGeneration) return;
      this.reconnectDelayMs = 1_000;
      this.onStatus?.("connected");
    });
    client.on(ControlEvent.DISCONNECTED, (details) => {
      if (this.stopped || generation !== this.connectionGeneration) return;
      this.scheduleReconnect(details.reason ?? "TikTok disconnected");
    });
    client.on(ControlEvent.ERROR, (error) => {
      if (!this.stopped && generation === this.connectionGeneration) {
        console.error("TikTok connection error:", error);
      }
    });
    client.on(WebcastEvent.STREAM_END, () => this.scheduleReconnect("TikTok stream ended"));
    client.on(WebcastEvent.CHAT, (data) => {
      const user = normalizedUser(data.user);
      if (user) this.emit({ type: "chat", user, text: data.content, ts: Date.now() });
    });
    client.on(WebcastEvent.MEMBER, (data) => {
      const user = normalizedUser(data.user);
      if (user) this.emit({ type: "join", user, ts: Date.now() });
    });
    client.on(WebcastEvent.LIKE, (data) => {
      const user = normalizedUser(data.user);
      if (user) this.emit({ type: "like", user, count: data.count, ts: Date.now() });
    });
    client.on(WebcastEvent.FOLLOW, (data) => {
      const user = normalizedUser(data.user);
      if (user) this.emit({ type: "follow", user, ts: Date.now() });
    });
    client.on(WebcastEvent.SHARE, (data) => {
      const user = normalizedUser(data.user);
      if (user) this.emit({ type: "share", user, ts: Date.now() });
    });
    client.on(WebcastEvent.GIFT, (data) => {
      const user = normalizedUser(data.user);
      if (!user) return;
      const gift = data.gift;
      this.emit({
        type: "gift",
        user,
        gift: {
          name: gift?.name || "Gift",
          diamonds: Math.max(0, gift?.diamondCount ?? 0),
          streak: Math.max(1, data.repeatCount || 1),
          streakEnd: data.repeatEnd !== 0,
        },
        ts: Date.now(),
      });
    });
    client.on(WebcastEvent.SUB_NOTIFY, (data) => {
      const user = normalizedUser(data.user);
      if (user) this.emit({ type: "subscribe", user, ts: Date.now() });
    });
    client.on(WebcastEvent.ROOM_USER, (data) => {
      const count = Number(data.totalUser);
      if (Number.isFinite(count) && count >= 0) {
        this.emit({
          type: "viewerCount",
          user: { id: "tiktok-live", name: "Live audience" },
          count,
          ts: Date.now(),
        });
      }
    });

    try {
      await connection.connect();
      if (this.stopped || generation !== this.connectionGeneration) {
        await connection.disconnect();
      }
    } catch (error) {
      if (this.stopped || generation !== this.connectionGeneration) return;
      console.error("TikTok connection attempt failed:", error);
      this.scheduleReconnect(error instanceof Error ? error.message : String(error));
    }
  }

  private scheduleReconnect(reason: string): void {
    if (this.stopped || this.reconnectTimer) return;
    const delay = this.reconnectDelayMs;
    this.reconnectDelayMs = Math.min(this.reconnectDelayMs * 2, 60_000);
    this.onStatus?.(`reconnecting in ${Math.ceil(delay / 1000)}s`);
    console.warn(`TikTok stream unavailable (${reason}); retrying in ${Math.ceil(delay / 1000)}s`);
    const connection = this.connection;
    this.connection = undefined;
    if (connection) void connection.disconnect().catch((error: unknown) => {
      console.error("TikTok reconnect cleanup failed:", error);
    });
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      void this.connect();
    }, delay);
  }

  private emit(event: NormalizedEvent): void {
    this.onEvent?.(event);
  }
}
