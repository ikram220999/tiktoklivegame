import assert from "node:assert/strict";
import test from "node:test";
import { loadRules } from "./config.js";
import { recordViewerVisit } from "./progression.js";
import { getViewerRank } from "./rules.js";

const ranks = loadRules().ranks;

test("lifetime heart ranks advance at configured thresholds", () => {
  assert.equal(getViewerRank(99, ranks), "Seedling");
  assert.equal(getViewerRank(100, ranks), "Gardener");
  assert.equal(getViewerRank(10_000, ranks), "Legend");
});

test("viewer streaks advance only on consecutive stream sessions", () => {
  let viewer = recordViewerVisit(undefined, "viewer-1", "Fern", 1, ranks);
  assert.equal(viewer.streak, 1);
  viewer = recordViewerVisit(viewer, "viewer-1", "Fern", 1, ranks);
  assert.equal(viewer.streak, 1);
  viewer = recordViewerVisit(viewer, "viewer-1", "Fern", 2, ranks);
  assert.equal(viewer.streak, 2);
  viewer = recordViewerVisit(viewer, "viewer-1", "Fern", 4, ranks);
  assert.equal(viewer.streak, 1);
});
