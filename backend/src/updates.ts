import type { PrismaClient } from "@prisma/client";
import { createHash } from "node:crypto";
import { readProviderTeam, readProviderTeamUpdates } from "./provider";
export async function refreshNextTeam(db: PrismaClient) {
  const aliases = await db.teamIdentity.findMany({
    where: { provider: "api-football" },
    select: { teamId: true, externalId: true },
    orderBy: { teamId: "asc" },
  });
  const recent = await db.providerCache.findMany({
    where: { key: { startsWith: "/players/squads?team=" } },
    select: { key: true, fetchedAt: true },
  });
  const fetched = new Map(recent.map((v) => [v.key, v.fetchedAt.getTime()]));
  const age = (id: string) => fetched.get("/players/squads?team=" + id) || 0;
  const club = aliases.sort((a, b) => age(a.externalId) - age(b.externalId))[0];
  if (!club || Date.now() - age(club.externalId) < 86400000) return;
  await readProviderTeam(db, club.teamId);
  await readProviderTeamUpdates(db, club.teamId);
}
export async function cachedUpdates(
  db: PrismaClient,
  kind: "transfers" | "injuries",
) {
  const rows = await db.providerCache.findMany({
    where: { key: { startsWith: "/" + kind + "?" } },
    orderBy: { fetchedAt: "desc" },
  });
  const seen = new Set<string>();
  const result = [];
  for (const row of rows) {
    for (const item of row.payload as any[]) {
      const items =
        kind === "transfers"
          ? item.transfers.map((t: any) => ({
              headline:
                item.player.name +
                " · " +
                (t.teams.out?.name || "Unknown origin") +
                " to " +
                (t.teams.in?.name || "Unknown destination"),
              date: t.date,
              summary: t.type || "Reported club movement",
              category: "Provider transfer record",
              teams: [t.teams.out?.name, t.teams.in?.name].filter(Boolean),
            }))
          : [
              {
                headline: item.player.name + " · " + item.player.reason,
                date: item.fixture.date,
                summary:
                  "Reported availability for this fixture. " +
                  (item.player.type || ""),
                category: "Injury report",
                teams: [item.team.name],
              },
            ];
      for (const n of items) {
        if (!n.date) continue;
        const id = createHash("sha256")
          .update(n.headline + "|" + n.date)
          .digest("hex")
          .slice(0, 20);
        if (seen.has(id)) continue;
        seen.add(id);
        result.push({
          ...n,
          id,
          publisher: "API-Football",
          status: "Confirmed", reliability: "Structured provider record", fetchedAt:row.fetchedAt.toISOString(),
          url: "https://www.api-football.com/",
          retrievedAt: row.fetchedAt.toISOString(),
          dateMeaning: kind === "injuries" ? "Fixture date" : "Transfer date",
          players: [],
        });
      }
    }
  }
  return result.sort((a, b) => b.date.localeCompare(a.date));
}
