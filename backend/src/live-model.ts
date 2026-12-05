import type { PrismaClient } from "@prisma/client";
let memo: { at: number; rows: any[] } | undefined;
export async function results(db: PrismaClient) {
  if (memo && Date.now() - memo.at < 60000) return memo.rows;
  const fixtures = await db.fixture.findMany({
    where: { provider: "espn", status: "finished" },
    include: {
      home: true,
      away: true,
      season: { include: { competition: true } },
    },
    orderBy: { date: "asc" },
  });
  const rows = fixtures.map((f) => ({
    id: "espn-" + f.externalId,
    home: f.home.name,
    away: f.away.name,
    hg: f.hg,
    ag: f.ag,
    date: f.date.toISOString(),
    status: f.status,
    competition: f.season.competition.name,
    season: String(f.season.year),
    round: f.round,
    syncedAt: f.syncedAt.toISOString(),
  }));
  memo = { rows, at: Date.now() };
  return rows;
}
const cached = new Map<string, { key: string; value: any }>();
export async function forecast(
  db: PrismaClient | undefined,
  m: any,
  source: string,
) {
  const unavailable = {
    available: false,
    reason: "Current model or sufficient provider history unavailable.",
  };
  if (!db || !process.env.ML_SERVICE_KEY || !process.env.ML_SERVICE_URL)
    return unavailable;
  const rows =
    source === "espn"
      ? await results(db)
      : (
          await db.fixture.findMany({
            where: {
              provider: "api-football",
              status: "finished",
              season: { competition: { name: m.competition } },
              date: { lt: new Date(m.date) },
            },
            include: { home: true, away: true },
            orderBy: { date: "asc" },
          })
        ).map((x) => ({
          ...x,
          competition: m.competition,
          date: x.date.toISOString(),
          home: x.home.name,
          away: x.away.name,
        }));
  const day = m.date.slice(0, 10),
    history = rows
      .filter(
        (x) =>
          x.competition === m.competition &&
          x.date.slice(0, 10) < day &&
          x.hg != null &&
          x.ag != null,
      )
      .map((x) => ({
        home: x.home,
        away: x.away,
        hg: x.hg,
        ag: x.ag,
        date: x.date.slice(0, 10),
      }));
  const key = JSON.stringify([
    day,
    history.at(-1),
    history.length,
    Math.floor(Date.now() / 60000),
    m.minute,
    m.hg,
    m.ag,
  ]);
  const hit = cached.get(m.id);
  if (hit?.key === key) return hit.value;
  try {
    const r = await fetch(process.env.ML_SERVICE_URL + "/predict", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-service-key": process.env.ML_SERVICE_KEY,
      },
      body: JSON.stringify({
        home: m.home,
        away: m.away,
        date: day,
        history,
        ...(m.status === "live"
          ? { minute: m.minute, homeScore: m.hg, awayScore: m.ag }
          : {}),
      }),
      signal: AbortSignal.timeout(12000),
    });
    if (!r.ok) return unavailable;
    const value = await r.json();
    if (cached.size > 2000) cached.clear();
    cached.set(m.id, { key, value });
    return value;
  } catch {
    return unavailable;
  }
}
