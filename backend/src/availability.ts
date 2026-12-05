import type { PrismaClient } from "@prisma/client";

type Evidence = {
  id: string;
  name: string;
  club: string;
  fetchedAt: string;
  availability: {
    fixtureDate: string;
    status: string;
    reason: string;
    fetchedAt: string;
    source: string;
    verification: string;
  };
};

export async function licensedAvailability(
  db: PrismaClient,
  playerId?: string,
) {
  const aliases = await db.playerIdentity.findMany({
    where: { provider: "api-football", ...(playerId ? { playerId } : {}) },
    select: { playerId: true, externalId: true },
  });
  const identities = new Map(
    aliases.map((alias) => [alias.externalId, alias.playerId]),
  );
  const caches = await db.providerCache.findMany({
    where: { key: { startsWith: "/injuries?" } },
    orderBy: { fetchedAt: "desc" },
  });
  const seen = new Set<string>();
  const reports: Evidence[] = [];
  for (const cache of caches) {
    if (!Array.isArray(cache.payload)) continue;
    for (const raw of cache.payload as any[]) {
      const id = identities.get(String(raw?.player?.id));
      const fixtureDate = raw?.fixture?.date;
      if (!id || !Number.isFinite(Date.parse(fixtureDate))) continue;
      const key = JSON.stringify([
        id,
        raw.fixture.id,
        raw.player.reason,
        raw.player.type,
      ]);
      if (seen.has(key)) continue;
      seen.add(key);
      const reason = String(raw.player.reason || raw.player.type || "");
      const status = /suspend|red card|yellow cards/i.test(reason)
        ? "Suspended"
        : /doubt|question/i.test(raw.player.type)
          ? "Doubtful"
          : /injur|fracture|strain|sprain|surgery/i.test(reason)
            ? "Injured"
            : "Unknown";
      const fetchedAt = cache.fetchedAt.toISOString();
      reports.push({
        id,
        name: raw.player.name,
        club: raw.team?.name,
        fetchedAt,
        availability: {
          status,
          reason,
          fixtureDate,
          fetchedAt,
          source: "API-Football",
          verification: "Confirmed",
        },
      });
    }
  }
  return reports.sort((a, b) =>
    b.availability.fixtureDate.localeCompare(a.availability.fixtureDate),
  );
}

export function currentReports(reports: Evidence[], now = Date.now()) {
  const current = new Map<string, Evidence>();
  for (const report of reports) {
    const kickoff = Date.parse(report.availability.fixtureDate);
    if (
      kickoff < now ||
      kickoff > now + 7 * 86400000 ||
      now - Date.parse(report.fetchedAt) > 86400000
    )
      continue;
    current.set(report.id, report);
  }
  return [...current.values()];
}
