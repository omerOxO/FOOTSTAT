import fs from "node:fs";
import path from "node:path";
import type {Match} from "./domain";
export * from "./domain";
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
export const predictions = readData<Record<string, any>>("predictions", {});
