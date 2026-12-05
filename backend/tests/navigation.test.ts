import test from "node:test";
import { execFileSync } from "node:child_process";
test("frontend navigation stays on FOOTSTAT", () =>
  execFileSync(process.execPath, ["scripts/check-links.mjs"]));
