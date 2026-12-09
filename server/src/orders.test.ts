import assert from "node:assert/strict";
import test from "node:test";
import { loadRules } from "./config.js";
import { resolveDish } from "./orders.js";

const keywords = loadRules().dishKeywords;

test("dish keywords match case-insensitively across punctuation", () => {
  assert.equal(resolveDish("Can I get TEH-TARIK please?", keywords), "tehTarik");
  assert.equal(resolveDish("char kuey teow, extra spicy", keywords), "charKwayTeow");
  assert.equal(resolveDish("hainanese chicken rice", keywords), "chickenRice");
});

test("unmatched comments receive a configurable random dish", () => {
  assert.equal(resolveDish("good evening!", keywords, () => 0), "nasiLemak");
  assert.equal(resolveDish("good evening!", keywords, () => 0.99), "charKwayTeow");
});
