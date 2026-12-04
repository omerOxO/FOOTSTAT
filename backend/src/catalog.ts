import fs from "node:fs";
import path from "node:path";
export type Match = {
  id: string;
  competition: string;
  season: string;
  home: string;
  away: string;
  date: string;
  hg: number | null;
  ag: number | null;
  round: string | number;
  status: string;
  venue?: string;
};
type ArchiveRow = Omit<Match, "status">;
export type Person = {
  id: string;
  name: string;
  club: string;
  country: string;
  position: string;
  shirt?: number;
  born?: string;
  height?: string;
  photo?: string;
  season: string;
  stats: Record<string, number>;
  career: unknown[];
  source: string;
};
export const readData = <T>(name: string, fallback: T): T => {
  const p = path.resolve("data", name + ".json");
  return fs.existsSync(p)
    ? JSON.parse(fs.readFileSync(p, "utf8").replace(/^\uFEFF/, ""))
    : fallback;
};
export const international = readData<ArchiveRow[]>("international", []);
export const archive = [
  ...readData<ArchiveRow[]>("matches", []),
  ...international,
];
export const cutoff = process.env.ARCHIVE_DATE || "2024-10-27";
export const season =
  archive
    .filter((m) => m.date.slice(0, 10) <= cutoff)
    .sort((a, b) => b.date.localeCompare(a.date))[0]?.season || "2024-25";
export const archiveMatches: Match[] = archive.map((m) => {
  let ended = m.date.slice(0, 10) < cutoff;
  return {
    ...m,
    hg: ended ? m.hg : null,
    ag: ended ? m.ag : null,
    status: ended ? "finished" : "upcoming",
  };
});
export const editorial = readData<{
  players: Person[];
  news: any[];
  socials: any[];
  credits: any[];
  transfers: any[];
}>("editorial", {
  players: [],
  news: [],
  socials: [],
  credits: [],
  transfers: [],
});
export function table(matches: Match[], side = "overall") {
  const rows = new Map<
    string,
    {
      team: string;
      p: number;
      w: number;
      d: number;
      l: number;
      gf: number;
      ga: number;
      gd: number;
      pts: number;
      form: string[];
    }
  >();
  for (const m of [...matches].sort((a, b) => a.date.localeCompare(b.date)))
    for (const home of [true, false]) {
      const team = home ? m.home : m.away;
      let r = rows.get(team);
      if (!r) {
        r = {
          team,
          p: 0,
          w: 0,
          d: 0,
          l: 0,
          gf: 0,
          ga: 0,
          gd: 0,
          pts: 0,
          form: [],
        };
        rows.set(team, r);
      }
      if (
        m.status !== "finished" ||
        m.hg == null ||
        m.ag == null ||
        (side === "home" && !home) ||
        (side === "away" && home)
      )
        continue;
      const gf = home ? m.hg : m.ag,
        ga = home ? m.ag : m.hg;
      const result = gf > ga ? "W" : gf < ga ? "L" : "D";
      r.p++;
      r.gf += gf;
      r.ga += ga;
      r.gd = r.gf - r.ga;
      r.pts += result === "W" ? 3 : result === "D" ? 1 : 0;
      if (result === "W") r.w++;
      else if (result === "D") r.d++;
      else r.l++;
      r.form.push(result);
      r.form = r.form.slice(-5);
    }
  return [...rows.values()].sort(
    (a, b) =>
      b.pts - a.pts ||
      b.gd - a.gd ||
      b.gf - a.gf ||
      a.team.localeCompare(b.team),
  );
}
export const teamKey = (s: string) =>
  s
    .toLowerCase()
    .replace(/\b(fc|afc|cf|ac|fk)\b/g, "")
    .replace(/[^a-z0-9]/g, "");
export const sameTeam = (a: string, b: string) => teamKey(a) === teamKey(b);
export const predictions = readData<Record<string, any>>("predictions", {});
