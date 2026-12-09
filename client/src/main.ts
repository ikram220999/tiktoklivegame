import "./style.css";
import { createIsland } from "./world";
import type { EventType, GameCommand, NormalizedEvent, WorldSnapshot } from "../../server/src/events";

type ServerMessage =
  | { type: "snapshot" | "event" | "world"; world: WorldSnapshot; event?: NormalizedEvent; sourceStatus?: string; paused?: boolean }
  | { type: "source.status"; sourceStatus: string }
  | { type: "game.command"; command: GameCommand }
  | { type: "game.skip" }
  | { type: "status"; paused: boolean };

const overlay = new URLSearchParams(location.search).get("overlay") === "1";
document.body.classList.toggle("overlay-mode", overlay);
const sceneElement = document.querySelector<HTMLElement>("#scene");
const status = document.querySelector<HTMLDivElement>("#connection-status")!;
const debugPanel = document.querySelector<HTMLElement>("#debug-panel");
const debugEvents = document.querySelector<HTMLDivElement>("#debug-events");
if (!sceneElement || !debugPanel || !debugEvents) {
  throw new Error("The Midnight Hawker interface is incomplete.");
}
const island = createIsland(sceneElement, overlay);
const presetForSliders = new URLSearchParams(location.search).get("time") ?? "night";
const lightingSliderDefaults = presetForSliders === "day"
  ? { sun: 2.8, ambient: 1.2, exposure: 1, bloom: 0.012 }
  : presetForSliders === "dusk"
    ? { sun: 1.75, ambient: 1.35, exposure: 0.88, bloom: 0.045 }
    : { sun: 1.15, ambient: 1.4, exposure: 0.8, bloom: 0.08 };
for (const [control, id] of [
  ["sun", "sun-intensity"],
  ["ambient", "ambient-intensity"],
  ["exposure", "exposure"],
  ["bloom", "bloom"],
] as const) {
  const slider = document.querySelector<HTMLInputElement>(`#${id}`);
  const output = slider?.parentElement?.querySelector("output");
  if (!slider) continue;
  slider.value = String(lightingSliderDefaults[control]);
  if (output) output.value = Number(slider.value).toFixed(2);
  slider.addEventListener("input", () => {
    const value = Number(slider.value);
    island.setLightingControl(control, value);
    if (output) output.value = value.toFixed(2);
  });
}

const eventTypes: EventType[] = ["chat", "like", "follow", "share", "gift"];
let socket: WebSocket | undefined;
let reconnectDelay = 1_000;
let reconnectTimer: number | undefined;
let paused = false;
let rainEnabled = true;
let cameraDrift = true;
let testName = "Mira";
let chatText = "roti canai please";

function connect(): void {
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  socket = new WebSocket(`${protocol}//${location.host}/ws`);
  socket.addEventListener("open", () => {
    reconnectDelay = 1_000;
    setConnection(true, "Connected to the event server");
  });
  socket.addEventListener("close", () => {
    setConnection(false, "Reconnecting to the event server");
    reconnectTimer = window.setTimeout(connect, reconnectDelay);
    reconnectDelay = Math.min(reconnectDelay * 2, 15_000);
  });
  socket.addEventListener("error", () => socket?.close());
  socket.addEventListener("message", ({ data }) => {
    try {
      handleServerMessage(JSON.parse(String(data)) as ServerMessage);
    } catch (error) {
      console.error("Could not read a server message:", error);
    }
  });
}

function setConnection(connected: boolean, message: string): void {
  status.classList.toggle("is-connected", connected);
  status.setAttribute("aria-label", message);
  status.title = message;
}

function userName(event: NormalizedEvent): string {
  return event.user.name || "A regular";
}

function showEventMoment(event: NormalizedEvent): void {
  const user = userName(event);
  switch (event.type) {
    case "chat":
      break;
    case "follow":
      island.showMoment(`${user} just joined us`);
      break;
    case "share":
      break;
    case "gift":
      island.showMoment(`${user} sent ${event.gift?.name ?? "the kitchen a gift"}`);
      break;
    case "like":
      break;
    case "join":
      island.showMoment(`${user} found a seat`);
      break;
    case "subscribe":
      island.showMoment(`${user} is a midnight regular`);
      break;
    case "viewerCount":
      break;
  }
}

function handleServerMessage(message: ServerMessage): void {
  if (message.type === "snapshot" || message.type === "event" || message.type === "world") {
    island.updateWorld(message.world);
    if (message.type === "snapshot") {
      paused = message.paused ?? false;
      setConnection(true, message.sourceStatus ?? "Connected");
    } else if (message.event) {
      if (message.event.type === "chat") {
        island.customer(message.event);
      } else if (message.event.type === "join") {
        island.customer(message.event);
        island.react(message.event);
        showEventMoment(message.event);
      } else {
        island.react(message.event);
        showEventMoment(message.event);
      }
    }
  } else if (message.type === "source.status") {
    setConnection(true, message.sourceStatus);
  } else if (message.type === "game.command") {
    applyCommand(message.command);
  } else if (message.type === "status") {
    paused = message.paused;
    island.showMoment(paused ? "Kitchen service paused" : "Kitchen service is back");
  } else if (message.type === "game.skip") {
    island.skipAnimation();
  }
}

function applyCommand(command: GameCommand): void {
  if (command.kind === "spawn") {
    command.objects.forEach((object) => island.spawn(object, command.flyover));
  } else if (command.kind === "effect") {
    island.effect(command.effect, command.user);
  } else if (command.kind === "toast") {
    island.showMoment(command.text);
  } else if (command.kind === "combo") {
    island.showMoment(`${command.user} sent ${command.count} gifts`);
  } else if (command.kind === "hawker") {
    island.hawker(command);
  } else {
    island.unlockDistrict(command.district);
  }
}

function sendEvent(type: EventType, giftDiamonds?: number): void {
  if (!socket || socket.readyState !== WebSocket.OPEN) {
    setConnection(false, "Event server is not connected");
    return;
  }
  const nameInput = document.querySelector<HTMLInputElement>("#viewer-name");
  const chatInput = document.querySelector<HTMLInputElement>("#chat-command");
  testName = nameInput?.value.trim() || testName;
  chatText = chatInput?.value.trim() || chatText;
  const event: NormalizedEvent = {
    type,
    user: { id: `sim-${testName.toLocaleLowerCase().replace(/[^a-z0-9]+/g, "-")}`, name: testName },
    ts: Date.now(),
  };
  if (type === "like") event.count = 12;
  if (type === "chat") event.text = chatText;
  if (type === "gift") {
    event.gift = { name: "Test gift", diamonds: giftDiamonds ?? 1, streak: 1, streakEnd: true };
  }
  socket.send(JSON.stringify({ type: "debug.event", event }));
}

for (const type of eventTypes) {
  const button = document.createElement("button");
  button.className = "debug-event-button";
  button.textContent = type === "chat" ? "Comment" : type[0].toUpperCase() + type.slice(1);
  button.addEventListener("click", () => sendEvent(type));
  debugEvents.append(button);
}
for (const [label, diamonds] of [["Gift 1", 1], ["Gift 2", 10], ["Gift 3", 100]] as const) {
  const button = document.createElement("button");
  button.className = "debug-event-button";
  button.textContent = label;
  button.addEventListener("click", () => sendEvent("gift", diamonds));
  debugEvents.append(button);
}
const rushButton = document.createElement("button");
rushButton.className = "debug-event-button";
rushButton.textContent = "Rush";
rushButton.addEventListener("click", () => sendControl({ type: "debug.rush" }));
debugEvents.append(rushButton);

document.querySelector("#debug-close")?.addEventListener("click", () => { debugPanel.hidden = true; });
document.querySelector("#rain-toggle")?.addEventListener("click", () => {
  rainEnabled = !rainEnabled;
  island.setRainEnabled(rainEnabled);
});
document.querySelector("#camera-toggle")?.addEventListener("click", () => {
  cameraDrift = !cameraDrift;
  island.setCameraDrift(cameraDrift);
});

function sendControl(message: object): void {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

window.addEventListener("keydown", (event) => {
  const target = event.target;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
  if (event.key === "`" || event.key === "~") {
    event.preventDefault();
    if (!overlay) debugPanel.hidden = !debugPanel.hidden;
  } else if (event.key.toLocaleLowerCase() === "r") {
    rainEnabled = !rainEnabled;
    island.setRainEnabled(rainEnabled);
  } else if (event.key.toLocaleLowerCase() === "c") {
    cameraDrift = !cameraDrift;
    island.setCameraDrift(cameraDrift);
  } else if (event.key === "1") {
    sendEvent("chat");
  } else if (event.key === "2") {
    sendEvent("gift", 1);
  } else if (event.key === "3") {
    sendEvent("gift", 10);
  } else if (event.key === "4") {
    sendEvent("gift", 100);
  } else if (event.key === "5") {
    sendControl({ type: "debug.rush" });
  } else if (event.key.toLocaleLowerCase() === "p") {
    paused = !paused;
    sendControl({ type: "debug.pause", paused });
  } else if (event.code === "Space") {
    event.preventDefault();
    sendControl({ type: "debug.skip" });
    island.skipAnimation();
  } else if (event.key === "Escape") {
    debugPanel.hidden = true;
  }
});

connect();
