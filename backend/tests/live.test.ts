import assert from "node:assert/strict";
import test from "node:test";
import { currentReports } from "../src/availability";
import { media } from "../src/media";
import { readFileSync } from "node:fs";

const now = Date.parse("2026-12-05T12:00Z");
function report(hours: number, age = 0) {
  const fetchedAt = new Date(now-age*3600000).toISOString();
  return {id:"test-player",name:"Test player",club:"Test club",fetchedAt,availability:{
    fixtureDate:new Date(now+hours*3600000).toISOString(),status:"Doubtful",
    reason:"Fitness test",fetchedAt,source:"API-Football",verification:"Confirmed"}};
}
test("fixture-specific availability expires and uses the nearest covered fixture",()=>{
  const nearest=report(6);
  assert.deepEqual(currentReports([report(200),report(48),nearest,report(1,25),report(-1)],now),[nearest]);
});
test("media proxy rejects unsupported hosts before fetching",async()=>{
  let status=0;
  await media({query:{src:"https://example.org/logo.png"}} as any,
    {sendStatus:(value:number)=>{status=value}} as any,()=>{});
  assert.equal(status,400);
});
test("live router imports the editorial catalog only inside its replay branch",()=>{
  const source=readFileSync("backend/src/football.ts","utf8");
  assert.match(source,/replay\s*\?\s*await import\("\.\/catalog"\)\s*:\s*null/);
  assert.doesNotMatch(source,/from\s+["'][^"']*(?:catalog|editorial|mock)["']/);
});
