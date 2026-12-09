import type { PersistedViewer } from "./persistence.js";
import type { RulesConfig } from "./rules.js";
import { getViewerRank } from "./rules.js";

export function recordViewerVisit(
  existing: PersistedViewer | undefined,
  id: string,
  name: string,
  streamNumber: number,
  ranks: RulesConfig["ranks"],
): PersistedViewer {
  const viewer = existing ?? {
    id,
    name,
    lifetimeHearts: 0,
    rank: getViewerRank(0, ranks),
    streak: 0,
    lastSeenStream: 0,
    followed: false,
  };
  viewer.name = name;
  if (viewer.lastSeenStream < streamNumber) {
    viewer.streak = viewer.lastSeenStream === streamNumber - 1 ? viewer.streak + 1 : 1;
    viewer.lastSeenStream = streamNumber;
  }
  return viewer;
}
