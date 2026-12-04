import type { PrismaClient } from "@prisma/client";
import { readProviderPlayer } from "./provider";
export async function providerPlayer(
  db: PrismaClient,
  id: string,
  year: number,
) {
  const source = await readProviderPlayer(db, id, year);
  const record = source?.data[0];
  if (!record) return null;
  const p = record.player as any;
  const periods = record.statistics.map((raw: any) => ({
    club: raw.team?.name,
    competition: raw.league?.name,
    season: raw.league?.season,
    position: raw.games?.position,
    shirt: raw.games?.number,
    stats: Object.fromEntries(
      Object.entries({
        appearances: raw.games?.appearences,
        starts: raw.games?.lineups,
        minutes: raw.games?.minutes,
        goals: raw.goals?.total,
        assists: raw.goals?.assists,
        shots: raw.shots?.total,
        "shots on target": raw.shots?.on,
        "key passes": raw.passes?.key,
        "pass accuracy": raw.passes?.accuracy,
        tackles: raw.tackles?.total,
        interceptions: raw.tackles?.interceptions,
        "duels won": raw.duels?.won,
        "yellow cards": raw.cards?.yellow,
        "red cards": raw.cards?.red,
      }).filter(([, value]) => value != null),
    ),
  }));
  const latest = periods[0];
  return {
    id,
    name: p.name,
    photo: p.photo,
    country: p.nationality,
    born: p.birth?.date,
    height: p.height,
    ...latest,
    career: [],
    periods,
    source: "https://www.api-football.com/",
    retrievedAt: source?.fetchedAt,
    stale: source?.stale,
  };
}
