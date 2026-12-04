import test from "node:test";
import assert from "node:assert/strict";
import {
  archiveMatches,
  cutoff,
  predictions,
  table,
  international,
} from "../src/catalog";
test("future scores stay concealed in replay", () => {
  const future = archiveMatches.filter((m) => m.date.slice(0, 10) >= cutoff);
  assert.ok(future.length);
  assert.ok(future.every((m) => m.hg === null && m.ag === null));
});
test("home and away standings conserve results", () => {
  const ms = archiveMatches.filter(
    (m) => m.competition === "Premier League" && m.season === "2024-25",
  );
  const rows = table(ms),
    home = table(ms, "home"),
    away = table(ms, "away");
  for (const r of rows) {
    const a = away.find((x) => x.team === r.team)!,
      h = home.find((x) => x.team === r.team)!;
    assert.equal(r.p, r.w + r.d + r.l);
    assert.equal(r.pts, h.pts + a.pts);
    assert.equal(r.gd, r.gf - r.ga);
  }
});
test("forecast coverage excludes future results", () => {
  for (const m of archiveMatches) {
    const p = predictions[m.id];
    if (!p) continue;
    assert.ok(p.dataThrough < m.date.slice(0, 10));
    assert.equal(p.history.home, 60);
    assert.equal(p.history.away, 60);
    assert.ok(
      Math.abs(
        Object.values<number>(p.probabilities).reduce((a, b) => a + b, 0) - 100,
      ) < 0.001,
    );
  }
});
test("national tournament contains unique fixtures", () => {
  assert.equal(new Set(international.map((m) => m.id)).size, 64);
});
