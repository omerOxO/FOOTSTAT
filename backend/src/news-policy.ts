const rules: [string, RegExp][] = [
  ["Suspension", /\bsuspend(?:ed|sion)?\b|\bsuspension\b|match ban/i],
  ["Fitness update", /return(?:s|ed)? to training|fit again|fitness test/i],
  ["Injury", /injur|hamstring|fracture|ankle problem/i],
  ["Disciplinary", /disciplinary|fine[ds]?\b|red card/i],
  ["Controversy", /allegation|alleged|investigation|accused/i],
  ["Interview", /interview|in conversation/i],
  ["Contract", /contract|renewal|extends deal/i],
  ["Transfer", /transfer|loan deal|signs for/i],
  ["Performance", /goals?|assists?|hat.trick|clean sheet/i],
];
export function categoryFor(headline: string) {
  return rules.find(([, r]) => r.test(headline))?.[0] || "General";
}
export function verificationFor(headline: string) {
  if (/alleg(?:es|ed|ation)|accus(?:ed|ation)/i.test(headline))
    return "Allegation";
  if (/rumou?r|speculat|linked with/i.test(headline)) return "Rumour";
  return "Reported";
}
export function publishable(headline: string) {
  return !/alleg(?:ed|ation)|accused|investigation|controversy/i.test(headline);
}
