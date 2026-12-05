import test from "node:test";
import assert from "node:assert/strict";
import { categoryFor, publishable, verificationFor } from "../src/news-policy";
const cases = [
  ["Player returns to training", "Fitness update"],
  ["Striker misses game with ankle problem", "Injury"],
  ["League imposes three-match ban", "Suspension"],
  ["Midfielder agrees contract renewal", "Contract"],
  ["Fullback signs for another club", "Transfer"],
  ["Coach discusses selection in interview", "Interview"],
  ["Hat-trick seals victory", "Performance"],
  ["Defender fined after dismissal", "Disciplinary"],
  ["Club opens investigation", "Controversy"],
  ["Club announces new training ground", "General"],
  ["Keeper gets the all-clear", "Fitness update"],
  ["Forward moves abroad", "Transfer"],
];
test("labelled headline regression set", () => {
  const correct = cases.filter(
    ([headline, category]) => categoryFor(headline) === category,
  ).length;
  console.log("Rules benchmark", correct, "/", cases.length);
  assert.ok(correct >= 10);
});
test("sensitive or speculative reports never get confirmed", () => {
  assert.equal(verificationFor("Forward linked with club"), "Rumour");
  assert.equal(verificationFor("Alleged incident"), "Allegation");
  assert.equal(publishable("Alleged incident"), false);
  assert.equal(verificationFor("Coach discusses game"), "Reported");
});
