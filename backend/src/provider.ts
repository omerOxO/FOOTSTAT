import { randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";

const SOURCE = "api-football";
const BASE = "https://v3.football.api-sports.io/";
const DAY = 86_400_000;
const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));
const numberEnv = (key: string, fallback: number, min: number) => {
  const value = Number(process.env[key] || fallback);
  return Number.isInteger(value) && value >= min ? value : fallback;
};
const interval = () => numberEnv("API_FOOTBALL_SYNC_MINUTES", 30, 1) * 60_000;
const asJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value));
type JsonRecord = Record<string, unknown>;
type Ref = { id: number; name: string; logo?: string };
type League = {
  league: Ref & { type: string };
  country: { name: string; code?: string };
  seasons: {
    year: number;
    start?: string;
    end?: string;
    current: boolean;
    coverage: JsonRecord;
  }[];
};
type RemoteFixture = {
  fixture: {
    id: number;
    date: string;
    venue: { id: number | null; name: string | null; city: string | null };
    status: { short: string; elapsed: number | null };
  };
  league: Ref & { season: number; round: string };
  teams: { home: Ref; away: Ref };
  goals: { home: number | null; away: number | null };
  events?: { time: { elapsed: number | null }; type: string; detail: string }[];
  lineups?: {
    team: Ref;
    formation: string | null;
    startXI: unknown[];
    substitutes: unknown[];
  }[];
  statistics?: {
    team: Ref;
    statistics: { type: string; value: number | string | null }[];
  }[];
};
type RemotePlayer = {
  id: number;
  name: string;
  photo?: string;
  number?: number;
  position?: string;
  nationality?: string;
  birth?: { date?: string };
  height?: string;
};
type ApiResponse<T> = {
  response: T[];
  errors?: Record<string, string> | string[];
  paging?: { current: number; total: number };
};
export type Cached<T> = {
  data: T[];
  fetchedAt: string;
  stale: boolean;
  error?: string;
};

export function matchStatus(code: string) {
  if (["1H", "HT", "2H", "ET", "BT", "P", "SUSP", "INT", "LIVE"].includes(code))
    return "live";
  if (["FT", "AET", "PEN", "AWD", "WO"].includes(code)) return "finished";
  if (["TBD", "NS"].includes(code)) return "upcoming";
  return "other";
}

class ProviderError extends Error {
  constructor(
    message: string,
    readonly retryable = false,
  ) {
    super(message);
  }
}

async function reserve(db: PrismaClient) {
  const day = new Date().toISOString().slice(0, 10);
  const limit = numberEnv("API_FOOTBALL_DAILY_LIMIT", 100, 1);
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "ProviderQuota" ("day","count") VALUES (${day},1)
    ON CONFLICT ("day") DO UPDATE SET "count"="ProviderQuota"."count"+1
    WHERE "ProviderQuota"."count" < ${limit} RETURNING "count"`;
  if (!rows.length)
    throw new ProviderError("Daily provider request budget reached");
}

let nextCall = 0;
async function requestPage<T>(db: PrismaClient, url: URL) {
  const apiKey = process.env.API_FOOTBALL_KEY;
  if (!apiKey) throw new ProviderError("Provider credentials are unavailable");
  for (let attempt = 0; ; attempt++) {
    // Reserve a local time slot before awaiting. Quota accounting is shared by all processes.
    const earliest = Math.max(Date.now(), nextCall);
    nextCall =
      earliest +
      Math.ceil(60_000 / numberEnv("API_FOOTBALL_PER_MINUTE", 10, 1));
    await sleep(Math.max(0, earliest - Date.now()));
    await reserve(db);
    try {
      const result = await fetch(url, {
        headers: { "x-apisports-key": apiKey },
        signal: AbortSignal.timeout(12_000),
      });
      if (!result.ok)
        throw new ProviderError(
          "Football provider HTTP " + result.status,
          result.status >= 500,
        );
      const body = (await result.json()) as ApiResponse<T>;
      if (body.errors && Object.keys(body.errors).length) {
        const keys = Object.keys(body.errors).filter((key) =>
          /^[a-z_ ]{1,25}$/i.test(key),
        );
        throw new ProviderError(
          "Football provider rejected request" +
            (keys.length ? " (" + keys.join(", ") + ")" : ""),
        );
      }
      if (!Array.isArray(body.response))
        throw new ProviderError("Invalid provider response");
      return body;
    } catch (error) {
      if (attempt >= 1 || (error instanceof ProviderError && !error.retryable))
        throw error;
      await sleep(1200);
    }
  }
}

const inFlight = new Map<string, Promise<Cached<unknown>>>();
async function cached<T>(
  db: PrismaClient,
  path: string,
  query: Record<string, string>,
  ttl: number,
): Promise<Cached<T>> {
  const url = new URL(path, BASE);
  for (const [key, value] of Object.entries(query).sort(([a], [b]) =>
    a.localeCompare(b),
  ))
    url.searchParams.set(key, value);
  const key = url.pathname + url.search;
  const previous = await db.providerCache.findUnique({ where: { key } });
  const old = previous && {
    data: previous.payload as T[],
    fetchedAt: previous.fetchedAt.toISOString(),
    stale: false,
  };
  if (old && Date.now() - Date.parse(old.fetchedAt) < ttl) return old;
  const pending = inFlight.get(key);
  if (pending) return pending as Promise<Cached<T>>;
  const job = (async () => {
    try {
      const first = await requestPage<T>(db, url);
      const rows = [...first.response];
      for (let page = 2; page <= (first.paging?.total ?? 1); page++) {
        url.searchParams.set("page", String(page));
        rows.push(...(await requestPage<T>(db, url)).response);
      }
      const fetchedAt = new Date();
      const record = { payload: asJson(rows), fetchedAt };
      await db.providerCache.upsert({
        where: { key },
        create: { key, ...record },
        update: record,
      });
      return { data: rows, fetchedAt: fetchedAt.toISOString(), stale: false };
    } catch (error) {
      if (old)
        return {
          ...old,
          stale: true,
          error:
            error instanceof Error ? error.message : "Provider unavailable",
        };
      throw error;
    }
  })();
  inFlight.set(key, job);
  try {
    return await job;
  } finally {
    inFlight.delete(key);
  }
}

export interface FootballProvider {
  catalogue(db: PrismaClient): Promise<Cached<League>>;
  fixtures(
    db: PrismaClient,
    league: number,
    season: number,
  ): Promise<Cached<RemoteFixture>>;
}
export const apiFootball: FootballProvider = {
  catalogue: (db) => cached(db, "leagues", {}, DAY),
  fixtures: (db, league, season) =>
    cached(
      db,
      "fixtures",
      { league: String(league), season: String(season) },
      interval(),
    ),
};

type Tx = Prisma.TransactionClient;
async function saveSeason(tx: Tx, entry: League, year: number) {
  const picked = entry.seasons.find((s) => s.year === year);
  if (!picked) throw new Error("Season unavailable");
  const country = await tx.country.upsert({
    where: { name: entry.country.name },
    create: { name: entry.country.name, code: entry.country.code },
    update: { code: entry.country.code },
  });
  const remote = { provider: SOURCE, externalId: String(entry.league.id) };
  const fields = {
    name: entry.league.name,
    kind: entry.league.type,
    countryId: country.id,
    logo: entry.league.logo,
  };
  const alias = await tx.competitionIdentity.upsert({
    where: { provider_externalId: remote },
    create: { ...remote, competition: { create: fields } },
    update: { competition: { update: fields } },
  });
  const competitionId = alias.competitionId;
  const values = {
    current: picked.current,
    coverage: asJson(picked.coverage),
    start: picked.start ? new Date(picked.start) : null,
    end: picked.end ? new Date(picked.end) : null,
  };
  return tx.season.upsert({
    where: { competitionId_year: { competitionId, year } },
    create: { competitionId, year, ...values },
    update: values,
  });
}

async function saveTeam(tx: Tx, team: Ref) {
  const remote = { provider: SOURCE, externalId: String(team.id) };
  const fields = { name: team.name, logo: team.logo };
  const alias = await tx.teamIdentity.upsert({
    where: { provider_externalId: remote },
    create: { ...remote, team: { create: fields } },
    update: { team: { update: fields } },
  });
  return alias.teamId;
}

async function persistMatches(
  db: PrismaClient,
  seasonId: string,
  rows: RemoteFixture[],
  fetchedAt: string,
) {
  const clubs = new Map(
    rows.flatMap((f) => [f.teams.home, f.teams.away]).map((t) => [t.id, t]),
  );
  const clubIds = new Map<number, string>();
  for (const team of clubs.values())
    clubIds.set(team.id, await saveTeam(db, team));
  const venues = new Map(
    rows
      .map((r) => r.fixture.venue)
      .filter((v) => v?.id && v?.name)
      .map((v) => [v.id!, v]),
  );
  const venueIds = new Map<number, string>();
  for (const [id, v] of venues) {
    const remote = { provider: SOURCE, externalId: String(id) };
    const fields = { name: v.name!, city: v.city };
    const venue = await db.stadium.upsert({
      where: { provider_externalId: remote },
      create: { ...remote, ...fields },
      update: fields,
    });
    venueIds.set(id, venue.id);
  }
  // A standings/results reader must see a complete fixture revision.
  await db.$transaction(
    async (tx) => {
      for (const r of rows) {
        const externalId = String(r.fixture.id);
        const fields = {
          seasonId,
          homeId: clubIds.get(r.teams.home.id)!,
          awayId: clubIds.get(r.teams.away.id)!,
          date: new Date(r.fixture.date),
          round: r.league.round ?? "",
          status: matchStatus(r.fixture.status.short),
          statusCode: r.fixture.status.short,
          minute: r.fixture.status.elapsed,
          hg: r.goals.home,
          ag: r.goals.away,
          stadiumId: venueIds.get(r.fixture.venue?.id ?? -1) ?? null,
          syncedAt: new Date(fetchedAt),
        };
        await tx.fixture.upsert({
          where: { provider_externalId: { provider: SOURCE, externalId } },
          create: { provider: SOURCE, externalId, ...fields },
          update: fields,
        });
      }
      await tx.season.update({
        where: { id: seasonId },
        data: { syncedAt: new Date(fetchedAt) },
      });
    },
    { timeout: 120_000 },
  );
}

const JOB = "api-football-fixtures";
export async function syncProvider(
  db: PrismaClient,
  provider: FootballProvider = apiFootball,
) {
  const token = randomUUID();
  const lease = new Date(Date.now() + 15 * 60_000);
  const locked = await db.$queryRaw<{ key: string }[]>`
    INSERT INTO "SyncState" ("key","leaseUntil","leaseToken") VALUES (${JOB},${lease},${token})
    ON CONFLICT ("key") DO UPDATE SET "leaseUntil"=EXCLUDED."leaseUntil","leaseToken"=EXCLUDED."leaseToken"
    WHERE "SyncState"."leaseUntil" IS NULL OR "SyncState"."leaseUntil"<NOW()
    RETURNING "key"`;
  if (!locked.length) return;
  const owner = { key: JOB, leaseToken: token };
  try {
    const catalog = await provider.catalogue(db);
    if (catalog.stale) throw new Error(catalog.error);
    const selected = new Set(
      (process.env.API_FOOTBALL_LEAGUES || "39")
        .split(",")
        .map((id) => Number(id.trim())),
    );
    const leagues = catalog.data.filter((entry) =>
      selected.has(entry.league.id),
    );
    if (!leagues.length) throw new Error("Configured competitions unavailable");
    const errors: string[] = [];
    for (const entry of leagues) {
      try {
        const year = process.env.API_FOOTBALL_SEASON
          ? Number(process.env.API_FOOTBALL_SEASON)
          : entry.seasons.find((s) => s.current)?.year;
        if (!year) throw new Error("Current season unavailable");
        const season = await db.$transaction((tx) =>
          saveSeason(tx, entry, year),
        );
        const result = await provider.fixtures(db, entry.league.id, year);
        if (result.stale) throw new Error(result.error);
        if (!result.data.length) throw new Error("No fixtures available");
        await persistMatches(db, season.id, result.data, result.fetchedAt);
        const count = Math.min(
          8,
          numberEnv("API_FOOTBALL_HISTORY_SEASONS", 0, 0),
        );
        const previous = entry.seasons
          .filter((s) => s.year < year)
          .sort((a, b) => b.year - a.year)
          .slice(0, count);
        for (const old of previous) {
          const past = await db.season.findUnique({
            where: {
              competitionId_year: {
                competitionId: season.competitionId,
                year: old.year,
              },
            },
          });
          if (past?.syncedAt) continue;
          const data = await provider.fixtures(db, entry.league.id, old.year);
          if (data.stale || !data.data.length) continue;
          const stored = await db.$transaction((tx) =>
            saveSeason(tx, entry, old.year),
          );
          await persistMatches(db, stored.id, data.data, data.fetchedAt);
        }
      } catch (error) {
        errors.push(
          entry.league.name +
            ": " +
            (error instanceof Error ? error.message : "Sync error"),
        );
      }
    }
    if (errors.length) throw new Error(errors.join(" • "));
    await db.syncState.updateMany({
      where: owner,
      data: { lastOk: new Date(), lastError: null },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Provider sync failed";
    await db.syncState.updateMany({
      where: owner,
      data: { lastError: message },
    });
    console.warn("[football sync]", message);
  } finally {
    await db.syncState.updateMany({
      where: owner,
      data: { leaseUntil: null, leaseToken: null },
    });
  }
}
export function startProviderSync(db: PrismaClient) {
  if (!process.env.API_FOOTBALL_KEY) return () => {};
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await syncProvider(db);
      if (process.env.API_FOOTBALL_ENRICH_TEAMS === "true") {
        const { refreshNextTeam } = await import("./updates");
        await refreshNextTeam(db);
      }
    } catch (error) {
      console.warn(
        "[football sync]",
        error instanceof Error ? error.message : "Sync failed",
      );
    } finally {
      running = false;
    }
  };
  run();
  const handle = setInterval(run, interval());
  handle.unref();
  return () => clearInterval(handle);
}

export async function readProviderSnapshot(db: PrismaClient) {
  const [rows, seasons, state] = await Promise.all([
    db.fixture.findMany({
      where: { provider: SOURCE },
      include: {
        season: { include: { competition: true } },
        home: true,
        away: true,
        stadium: true,
      },
      orderBy: { date: "desc" },
    }),
    db.season.findMany({
      where: { competition: { aliases: { some: { provider: SOURCE } } } },
      include: { competition: { include: { country: true } } },
      orderBy: { year: "desc" },
    }),
    db.syncState.findUnique({ where: { key: JOB } }),
  ]);
  const cutoff = Date.now() - interval() * 2;
  return {
    matches: rows.map((r) => ({
      id: r.id,
      competition: r.season.competition.name,
      competitionId: r.season.competitionId,
      leagueLogo: r.season.competition.logo,
      season: String(r.season.year),
      date: r.date.toISOString(),
      home: r.home.name,
      homeId: r.home.id,
      homeLogo: r.home.logo,
      away: r.away.name,
      awayId: r.away.id,
      awayLogo: r.away.logo,
      hg: r.hg,
      ag: r.ag,
      round: r.round,
      status: r.status,
      statusCode: r.statusCode,
      minute: r.minute,
      venue: r.stadium?.name ?? null,
      syncedAt: r.syncedAt.toISOString(),
      stale: r.syncedAt.getTime() < cutoff,
    })),
    competitions: seasons.map((s) => ({
      id: s.competitionId,
      name: s.competition.name,
      country: s.competition.country?.name,
      logo: s.competition.logo,
      season: s.year,
      coverage: s.coverage,
      syncedAt: s.syncedAt?.toISOString() ?? null,
    })),
    syncedAt: state?.lastOk?.toISOString() ?? null,
    stale:
      !!state?.lastError || !state?.lastOk || state.lastOk.getTime() < cutoff,
    error: state?.lastError ?? null,
  };
}

export async function readProviderMatch(db: PrismaClient, id: string) {
  const fixture = await db.fixture.findFirst({
    where: { id, provider: SOURCE },
  });
  if (!fixture) return null;
  const result = await cached<RemoteFixture>(
    db,
    "fixtures",
    { id: fixture.externalId },
    fixture.status === "live"
      ? 60_000
      : fixture.status === "finished"
        ? DAY
        : interval(),
  );
  const r = result.data[0];
  if (!r) return null;
  return {
    fetchedAt: result.fetchedAt,
    stale: result.stale,
    events: r.events ?? [],
    lineups: r.lineups ?? [],
    statistics: r.statistics ?? [],
    source: "API-Football",
  };
}

export async function readProviderTeam(db: PrismaClient, id: string) {
  const alias = await db.teamIdentity.findFirst({
    where: { teamId: id, provider: SOURCE },
  });
  if (!alias) return null;
  const team = await cached<{
    team: Ref & { national: boolean; country: string; founded: number | null };
    venue: { name: string; city: string };
  }>(db, "teams", { id: alias.externalId }, DAY);
  const squad = await cached<{ team: Ref; players: RemotePlayer[] }>(
    db,
    "players/squads",
    { team: alias.externalId },
    DAY,
  );
  if (team.data[0]?.team) {
    const t = team.data[0].team;
    await db.team.update({
      where: { id },
      data: { national: t.national, founded: t.founded },
    });
  }
  const players = [];
  for (const p of squad.data[0]?.players ?? []) {
    const remote = { provider: SOURCE, externalId: String(p.id) };
    const fields = { name: p.name, photo: p.photo };
    const mapped = await db.playerIdentity.upsert({
      where: { provider_externalId: remote },
      create: { ...remote, player: { create: fields } },
      update: { player: { update: fields } },
    });
    players.push({ ...p, id: mapped.playerId });
  }
  return {
    team: team.data[0]?.team ?? null,
    venue: team.data[0]?.venue ?? null,
    players,
    fetchedAt: team.fetchedAt,
    squadFetchedAt: squad.fetchedAt,
    stale: team.stale || squad.stale,
  };
}

export async function readProviderPlayer(
  db: PrismaClient,
  id: string,
  year: number,
) {
  if (
    !Number.isInteger(year) ||
    year < 1850 ||
    year > new Date().getUTCFullYear() + 1
  )
    throw new Error("Invalid season");
  const alias = await db.playerIdentity.findFirst({
    where: { playerId: id, provider: SOURCE },
  });
  return alias
    ? cached<{ player: RemotePlayer; statistics: JsonRecord[] }>(
        db,
        "players",
        { id: alias.externalId, season: String(year) },
        DAY,
      )
    : null;
}

export async function readProviderStandings(
  db: PrismaClient,
  id: string,
  year: number,
) {
  const alias = await db.competitionIdentity.findFirst({
    where: { competitionId: id, provider: SOURCE },
  });
  const season = await db.season.findUnique({
    where: { competitionId_year: { competitionId: id, year } },
  });
  if (!season || !alias || !(season.coverage as JsonRecord)?.standings)
    return null;
  return cached<JsonRecord>(
    db,
    "standings",
    { league: alias.externalId, season: String(year) },
    interval(),
  );
}
type TransferFeed = {
  player: Ref;
  transfers: { date: string; type: string; teams: { in: Ref; out: Ref } }[];
  update?: string;
};
type InjuryFeed = {
  player: Ref & { type: string; reason: string };
  fixture: { id: number; date: string };
  team: Ref;
};

export async function readProviderTeamUpdates(db: PrismaClient, id: string) {
  const alias = await db.teamIdentity.findFirst({
    where: { teamId: id, provider: SOURCE },
  });
  if (!alias) return null;
  const reference = await db.fixture.findFirst({
    where: { provider: SOURCE, OR: [{ homeId: id }, { awayId: id }] },
    orderBy: { date: "desc" },
    include: { season: true },
  });
  const season = reference?.season;
  const injuriesCovered = !!(season?.coverage as JsonRecord | null)?.injuries;
  const [transferResult, injuryResult] = await Promise.allSettled([
    cached<TransferFeed>(db, "transfers", { team: alias.externalId }, DAY),
    injuriesCovered && season
      ? cached<InjuryFeed>(
          db,
          "injuries",
          { team: alias.externalId, season: String(season.year) },
          6 * 3_600_000,
        )
      : Promise.resolve(null),
  ]);
  const trs =
    transferResult.status === "fulfilled" ? transferResult.value : null;
  const ins = injuryResult.status === "fulfilled" ? injuryResult.value : null;
  const errors = [transferResult, injuryResult].flatMap((r) =>
    r.status === "rejected"
      ? [r.reason instanceof Error ? r.reason.message : "Resource unavailable"]
      : [],
  );
  if (trs?.error) errors.push(trs.error);
  if (ins?.error) errors.push(ins.error);
  const transfers = (trs?.data ?? [])
    .flatMap((row) =>
      row.transfers
        .filter(
          (t) =>
            t.teams.in?.id === Number(alias.externalId) ||
            t.teams.out?.id === Number(alias.externalId),
        )
        .map((t) => ({
          player: row.player.name,
          type: t.type,
          date: t.date,
          from: t.teams.out?.name ?? null,
          to: t.teams.in?.name ?? null,
          source: "API-Football",
          publishedAt: row.update ?? null,
        })),
    )
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const injuries = (ins?.data ?? [])
    .map((row) => ({
      player: row.player.name,
      type: row.player.type,
      reason: row.player.reason,
      fixtureDate: row.fixture.date,
      source: "API-Football",
      publishedAt: null,
    }))
    .sort((a, b) => String(b.fixtureDate).localeCompare(String(a.fixtureDate)));
  return {
    transfers,
    injuries,
    injuriesCovered,
    transfersFetchedAt: trs?.fetchedAt ?? null,
    injuriesFetchedAt: ins?.fetchedAt ?? null,
    stale: !!(trs?.stale || ins?.stale || errors.length),
    errors,
  };
}

export type ArchiveFixture = {
  id: string;
  competition: string;
  season: string;
  home: string;
  away: string;
  date: string;
  hg: number | null;
  ag: number | null;
  round: string | number;
};

// Public-domain archive names are unique inside a competition. Provider aliases can be
// explicitly cross-linked to the same canonical records when a verified mapping exists.
export async function importArchive(db: PrismaClient, rows: ArchiveFixture[],provider="openfootball") {
  const competitionIds = new Map<string, string>();
  const seasonIds = new Map<string, string>();
  const teamIds = new Map<string, string>();
  const timestamp = new Date();
  return db.$transaction(
    async (tx) => {
      // Serialise imports across deploy replicas and avoid races while creating aliases.
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(61847209)`;
      for (const name of new Set(rows.map((r) => r.competition))) {
        const remote = { provider, externalId: name };
        const alias = await tx.competitionIdentity.upsert({
          where: { provider_externalId: remote },
          create: {
            ...remote,
            competition: {
              create: {
                name,
                kind: name === "FIFA World Cup" ? "Cup" : "League",
              },
            },
          },
          update: {},
        });
        competitionIds.set(name, alias.competitionId);
      }
      const importRows = [];
      for (const r of rows) {
        const competitionId = competitionIds.get(r.competition)!;
        const seasonKey = JSON.stringify([r.competition, r.season]);
        let seasonId = seasonIds.get(seasonKey);
        if (!seasonId) {
          const year = Number(r.season.slice(0, 4));
          if (!Number.isInteger(year) || year < 1850)
            throw new Error("Invalid archive season: " + r.season);
          const season = await tx.season.upsert({
            where: { competitionId_year: { competitionId, year } },
            create: { competitionId, year, syncedAt: timestamp },
            update: {},
          });
          seasonIds.set(seasonKey, season.id);
          seasonId = season.id;
        }
        const sides = [];
        for (const name of [r.home, r.away]) {
          const key = JSON.stringify([r.competition, name]);
          let teamId = teamIds.get(key);
          if (!teamId) {
            const remote = { provider, externalId: key };
            const alias = await tx.teamIdentity.upsert({
              where: { provider_externalId: remote },
              create: {
                ...remote,
                team: {
                  create: {
                    name,
                    national: r.competition === "FIFA World Cup",
                  },
                },
              },
              update: {},
            });
            teamIds.set(key, alias.teamId);
            teamId = alias.teamId;
          }
          sides.push(teamId);
        }
        if (
          !Number.isInteger(r.hg) ||
          !Number.isInteger(r.ag) ||
          r.hg! < 0 ||
          r.ag! < 0
        )
          throw new Error("Archive result missing score: " + r.id);
        importRows.push({
          id: randomUUID(),
          externalId: r.id,
          seasonId,
          homeId: sides[0],
          awayId: sides[1],
          date: new Date(r.date).toISOString(),
          round: String(r.round),
          hg: r.hg,
          ag: r.ag,
        });
      }
      for (let i = 0; i < importRows.length; i += 1000) {
        const batch = JSON.stringify(importRows.slice(i, i + 1000));
        await tx.$executeRaw`
        INSERT INTO "Fixture" ("id","provider","externalId","seasonId","homeId","awayId","date","round","status","statusCode","hg","ag","syncedAt")
        SELECT b."id",${provider},b."externalId",b."seasonId",b."homeId",b."awayId",b."date",b."round",'finished','FT',b."hg",b."ag",${timestamp}
        FROM jsonb_to_recordset(${batch}::jsonb) AS b("id" text,"externalId" text,"seasonId" text,"homeId" text,"awayId" text,"date" timestamptz,"round" text,"hg" integer,"ag" integer)
        ON CONFLICT ("provider","externalId") DO UPDATE SET "seasonId"=EXCLUDED."seasonId","homeId"=EXCLUDED."homeId","awayId"=EXCLUDED."awayId",
        "date"=EXCLUDED."date","round"=EXCLUDED."round","hg"=EXCLUDED."hg","ag"=EXCLUDED."ag","syncedAt"=EXCLUDED."syncedAt"
        WHERE ("Fixture"."seasonId","Fixture"."homeId","Fixture"."awayId","Fixture"."date","Fixture"."round","Fixture"."hg","Fixture"."ag")
        IS DISTINCT FROM (EXCLUDED."seasonId",EXCLUDED."homeId",EXCLUDED."awayId",EXCLUDED."date",EXCLUDED."round",EXCLUDED."hg",EXCLUDED."ag")`;
      }
      return {
        fixtures: rows.length,
        seasons: seasonIds.size,
        teams: teamIds.size,
      };
    },
    { timeout: 180_000, maxWait: 30_000 },
  );
}
