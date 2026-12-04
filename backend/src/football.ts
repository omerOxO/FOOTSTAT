import { cachedUpdates } from "./updates";
import { providerPlayer } from "./player-profile";
import { liveSnapshot } from "./cache";
import { currentNews } from "./news";
import { Router } from "express";
import type { PrismaClient } from "@prisma/client";
import {
  archiveMatches,
  international,
  cutoff,
  season,
  editorial,
  table,
  sameTeam,
  predictions,
  readData,
  type Match,
} from "./catalog";
import {
  readProviderStandings,
  readProviderMatch,
  readProviderTeam,
  readProviderTeamUpdates,
} from "./provider";
const asc = (a: Match, b: Match) => a.date.localeCompare(b.date);
const sortUpcoming = (ms: Match[]) =>
  ms.filter((m) => m.status === "upcoming").sort(asc);
const sortResults = (ms: Match[]) =>
  ms.filter((m) => m.status === "finished").sort((a, b) => asc(b, a));
const replayPrediction = (m: Match) => {
  const p = predictions[m.id];
  return p && p.dataThrough < cutoff ? p : null;
};
const distinct = (items: string[]) => [...new Set(items)].sort();
export function football(db?: PrismaClient) {
  const r = Router();
  const source = readData<any>("source", {});
  const live = !!db && !!process.env.API_FOOTBALL_KEY;
  r.use(async (_req, res, next) => {
    const snapshot = live ? await liveSnapshot(db!) : null;
    res.locals.news = live
      ? currentNews().stories
      : editorial.news.filter((n) => n.date.slice(0, 10) <= cutoff);
    res.locals.matches = snapshot ? snapshot.matches : archiveMatches;
    res.locals.meta = {
      mode: live ? "provider" : "archive",
      date: live ? new Date().toISOString().slice(0, 10) : cutoff,
      season: live ? "Current" : season,
      source: live ? "API-Football" : "OpenFootball",
      syncedAt: live ? snapshot?.syncedAt || null : source.retrievedAt || null,
      stale: snapshot?.stale || false,
      error: snapshot?.error || null,
    };
    next();
  });
  r.get("/stream", (req, res) => {
    res.set({
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
    res.flushHeaders();
    let previous = res.locals.meta.syncedAt;
    res.write(": connected\n\n");
    const timer = setInterval(async () => {
      try {
        const snap = live ? await liveSnapshot(db!) : null;
        if (snap?.syncedAt && snap.syncedAt !== previous) {
          previous = snap.syncedAt;
          res.write("data: " + JSON.stringify({ syncedAt: previous }) + "\n\n");
        } else res.write(": heartbeat\n\n");
      } catch {
        res.end();
      }
    }, 15000);
    req.on("close", () => clearInterval(timer));
  });
  r.get("/overview", (_req, res) => {
    const all: Match[] = res.locals.matches,
      meta = res.locals.meta,
      ms = all.filter((m) => live || m.season === season),
      up = sortUpcoming(ms),
      day = up.filter((m) => m.date.startsWith(meta.date)),
      eng = day.filter((m) => m.competition === "Premier League");
    const hero =
      (live ? up : eng.filter((m) => m.home.includes("Arsenal")))[0] ||
      up[0] ||
      sortResults(ms)[0];
    res.json({
      meta,
      hero,
      matchday: (eng.length ? eng : day.length ? day : up).slice(0, 8),
      upcoming: up.slice(0, 12),
      results: sortResults(ms).slice(0, 12),
      live: ms.filter((m) => m.status === "live"),
      competitions: distinct(ms.map((m) => m.competition)),
      players: editorial.players,
      news: res.locals.news,
      credits: editorial.credits,
      table: table(
        ms.filter(
          (m) =>
            m.competition === hero?.competition && m.season === hero?.season,
        ),
      ).slice(0, 6),
    });
  });
  r.get("/search", async (req, res) => {
    const q = String(req.query.q || "")
        .toLowerCase()
        .trim(),
      ms: Match[] = res.locals.matches;
    if (!q) return void res.json([]);
    const entities = [
      ...distinct(ms.flatMap((m) => [m.home, m.away])).map((name) => ({
        kind: "teams",
        id: name,
        name,
      })),
      ...distinct(ms.map((m) => m.competition)).map((name) => ({
        kind: "competitions",
        id: name,
        name,
      })),
      ...editorial.players.map((p) => ({
        kind: "players",
        id: p.id,
        name: p.name,
      })),
    ];
    if (live) {
      const players = await db!.player.findMany({
        where: { name: { contains: q, mode: "insensitive" } },
        select: { id: true, name: true },
        take: 20,
      });
      entities.push(...players.map((p) => ({ ...p, kind: "players" })));
    }
    const games = [...ms]
      .sort((a, b) => b.date.localeCompare(a.date))
      .filter((m) => (m.home + " vs " + m.away).toLowerCase().includes(q))
      .slice(0, 8)
      .map((m) => ({
        kind: "matches",
        id: m.id,
        name: m.home + " vs " + m.away + " · " + m.date.slice(0, 10),
      }));
    res.json([
      ...entities.filter((e) => e.name.toLowerCase().includes(q)).slice(0, 24),
      ...games,
    ]);
  });
  r.get(["/matches", "/fixtures", "/results"], (req, res) => {
    const q = req.query;
    if (
      ["page", "limit"].some(
        (k) =>
          q[k] !== undefined &&
          (!Number.isSafeInteger(Number(q[k])) || Number(q[k]) < 1),
      )
    )
      return void res
        .status(400)
        .json({ error: "Page and limit must be positive integers" });
    let ms: Match[] = res.locals.matches;
    const status =
      q.status ||
      (req.path === "/fixtures"
        ? "upcoming"
        : req.path === "/results"
          ? "finished"
          : null);
    ms = ms
      .filter(
        (m) =>
          (!status || m.status === status) &&
          (!q.competition || m.competition === q.competition) &&
          (!q.team || m.home === q.team || m.away === q.team) &&
          (!q.date || m.date.startsWith(String(q.date))) &&
          (!q.round || m.round === q.round) &&
          (!q.season || m.season === q.season),
      )
      .sort(
        q.sort === "desc" || (!q.sort && status === "finished")
          ? (a, b) => asc(b, a)
          : asc,
      );
    const page = Math.max(1, Math.floor(Number(q.page) || 1)),
      limit = Math.min(100, Math.max(1, Number(q.limit) || 25));
    res.json({
      items: ms.slice((page - 1) * limit, page * limit),
      total: ms.length,
      page,
    });
  });
  r.get("/matches/:id", async (req, res) => {
    const ms: Match[] = res.locals.matches,
      m = ms.find((m) => m.id === req.params.id);
    if (!m) return void res.status(404).json({ error: "Match unavailable" });
    res.json({
      match: m,
      news: res.locals.news.filter((n: any) =>
        n.teams?.some(
          (t: string) => sameTeam(t, m.home) || sameTeam(t, m.away),
        ),
      ),
      detail: live
        ? await readProviderMatch(db!, m.id).catch(() => ({
            events: [],
            lineups: [],
            statistics: [],
            stale: true,
          }))
        : { events: (m as any).events || [] },
      h2h: sortResults(
        ms.filter(
          (x) =>
            x.date < m.date &&
            [x.home, x.away].includes(m.home) &&
            [x.home, x.away].includes(m.away),
        ),
      ).slice(0, 10),
      prediction: !live ? replayPrediction(m) : null,
    });
  });
  r.get("/predictions/:id", async (req, res) => {
    const m = (res.locals.matches as Match[]).find(
      (m) => m.id === req.params.id,
    );
    if (!m) return void res.status(404).json({ error: "Match unavailable" });
    if (!live)
      return void res.json(
        replayPrediction(m) || {
          available: false,
          reason:
            "No eligible forecast using results available on the replay date.",
        },
      );
    if (!process.env.ML_SERVICE_URL)
      return void res.json({
        available: false,
        reason: "No evaluated model output for this fixture.",
      });
    try {
      const out = await fetch(process.env.ML_SERVICE_URL + "/predict", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "X-Service-Key": process.env.ML_SERVICE_KEY || "",
        },
        body: JSON.stringify({
          home: m.home,
          away: m.away,
          date: m.date.slice(0, 10),
          history: live
            ? (res.locals.matches as Match[])
                .filter(
                  (x) =>
                    x.status === "finished" &&
                    x.hg != null &&
                    x.ag != null &&
                    x.date.slice(0, 10) < m.date.slice(0, 10),
                )
                .slice(0, 20000)
                .map((x) => ({
                  home: x.home,
                  away: x.away,
                  date: x.date.slice(0, 10),
                  hg: x.hg,
                  ag: x.ag,
                }))
            : [],
        }),
        signal: AbortSignal.timeout(5000),
      });
      res.json(
        out.ok
          ? await out.json()
          : { available: false, reason: "Historical coverage unavailable." },
      );
    } catch {
      res.json({ available: false, reason: "Prediction service unavailable." });
    }
  });
  r.get("/national", async (_req, res) =>
    res.json(
      live
        ? (
            await db!.team.findMany({
              where: { national: true },
              select: { name: true },
            })
          ).map((x) => x.name)
        : distinct(international.flatMap((m) => [m.home, m.away])),
    ),
  );
  r.get(["/leagues", "/competitions", "/teams", "/seasons"], (req, res) => {
    const ms: Match[] = res.locals.matches;
    res.json(
      distinct(
        req.path === "/teams"
          ? ms
              .filter((m) => live || m.season === season)
              .flatMap((m) => [m.home, m.away])
          : req.path === "/seasons"
            ? ms.map((m) => m.season)
            : ms.map((m) => m.competition),
      ),
    );
  });
  r.get(
    ["/competitions/:id", "/teams/:id", "/standings/:id", "/analytics/:id"],
    async (req, res) => {
      const ms: Match[] = res.locals.matches,
        id = String(req.params.id),
        club = req.path.startsWith("/teams/");
      const history = ms.filter((m) =>
        club
          ? sameTeam(m.home, id) || sameTeam(m.away, id)
          : m.competition === id,
      );
      if (!history.length)
        return void res.status(404).json({ error: "No matching records" });
      const seasons = distinct(history.map((m) => m.season)).reverse(),
        chosen = String(req.query.season || seasons[0]),
        scope = history.filter((m) => m.season === chosen),
        standings = table(scope, String(req.query.side || "overall")),
        results = sortResults(scope);
      const t = scope[0] as any,
        tid = t && (sameTeam(t.home, id) ? t.homeId : t.awayId);
      const provider =
        live && club && tid
          ? await readProviderTeam(db!, tid).catch(() => null)
          : null;
      const official =
        live &&
        !club &&
        t?.competitionId &&
        (!req.query.side || req.query.side === "overall")
          ? await readProviderStandings(
              db!,
              t.competitionId,
              Number(chosen),
            ).catch(() => null)
          : null;
      const officialGroups = (official?.data[0] as any)?.league?.standings as
        any[][] | undefined;
      const normalizedGroups = officialGroups?.map((group) =>
        group.map((v) => ({
          team: v.team.name,
          p: v.all.played,
          w: v.all.win,
          d: v.all.draw,
          l: v.all.lose,
          gf: v.all.goals.for,
          ga: v.all.goals.against,
          gd: v.goalsDiff,
          pts: v.points,
          form: String(v.form || "").split(""),
        })),
      );
      res.json({
        provider,
        name: club && t ? (sameTeam(t.home, id) ? t.home : t.away) : id,
        season: chosen,
        seasons,
        competition: scope[0]?.competition,
        teams: distinct(scope.flatMap((m) => [m.home, m.away])),
        standings:
          normalizedGroups?.length === 1 ? normalizedGroups[0] : standings,
        squad:
          provider?.players.map((p) => ({
            ...p,
            club: id,
            shirt: p.number,
            country: p.nationality || "",
            season: chosen,
          })) || editorial.players.filter((p) => sameTeam(p.club, id)),
        upcoming: sortUpcoming(scope).slice(0, 50),
        results: results.slice(0, 50),
        rounds: distinct(scope.map((m) => String(m.round))),
        live: scope.filter((m) => m.status === "live"),
        played: results.length,
        goals: results.reduce((sum, m) => sum + (m.hg ?? 0) + (m.ag ?? 0), 0),
        groups:
          normalizedGroups && normalizedGroups.length > 1
            ? Object.fromEntries(
                normalizedGroups.map((g, i) => [
                  officialGroups?.[i]?.[0]?.group || String(i + 1),
                  g,
                ]),
              )
            : id === "FIFA World Cup"
              ? Object.fromEntries(
                  distinct(
                    scope.map((x) => (x as any).group).filter(Boolean),
                  ).map((g) => [
                    g,
                    table(
                      scope.filter((x) => (x as any).group === g),
                      String(req.query.side || "overall"),
                    ),
                  ]),
                )
              : null,
        socials: editorial.socials.filter(
          (x) => x.verified && sameTeam(x.entity, id),
        ),
      });
    },
  );
  r.get("/players", async (_req, res) => {
    const known = live
      ? await db!.player.findMany({
          where: { aliases: { some: { provider: "api-football" } } },
          orderBy: { name: "asc" },
          take: 500,
        })
      : [];
    res.json([
      ...editorial.players,
      ...known.map((p) => ({
        ...p,
        club: "",
        country: "",
        position: "",
        season: "",
      })),
    ]);
  });
  r.get("/players/:id", async (req, res) => {
    const p = editorial.players.find((p) => p.id === req.params.id);
    if (!p && live) {
      const year = Number(
        req.query.season ||
          process.env.API_FOOTBALL_SEASON ||
          res.locals.matches[0]?.season ||
          new Date().getUTCFullYear(),
      );
      const profile = await providerPlayer(db!, String(req.params.id), year);
      if (profile) return void res.json(profile);
    }
    if (!p) return void res.status(404).json({ error: "Player unavailable" });
    res.json({
      ...p,
      news: res.locals.news.filter((n: any) => n.players?.includes(p.id)),
      socials: editorial.socials.filter(
        (s) => s.entityType === "player" && s.entity === p.name && s.verified,
      ),
    });
  });
  r.get("/team-updates/:id", async (req, res) => {
    const team = String(req.params.id),
      m = (res.locals.matches as any[]).find(
        (x) => sameTeam(x.home, team) || sameTeam(x.away, team),
      );
    const updates =
      live && m
        ? await readProviderTeamUpdates(
            db!,
            sameTeam(m.home, team) ? m.homeId : m.awayId,
          )
        : null;
    res.json({
      updates,
      items: res.locals.news.filter((n: any) =>
        n.teams?.some((x: string) => sameTeam(x, team)),
      ),
      socials: editorial.socials.filter(
        (s) => s.verified && sameTeam(s.entity, team),
      ),
    });
  });
  r.get(["/news", "/transfers", "/injuries", "/socials"], async (req, res) =>
    res.json(
      live && (req.path === "/injuries" || req.path === "/transfers")
        ? [
            ...(await cachedUpdates(
              db!,
              req.path === "/injuries" ? "injuries" : "transfers",
            )),
            ...res.locals.news.filter((n: any) =>
              n.category
                .toLowerCase()
                .includes(req.path === "/injuries" ? "injur" : "transfer"),
            ),
          ]
        : req.path === "/socials"
          ? editorial.socials
          : req.path === "/news"
            ? res.locals.news
            : req.path === "/transfers" && !live
              ? editorial.transfers.map((t) => ({
                  ...t,
                  category: t.status + " transfer",
                  headline: t.player + " joins " + t.to,
                  summary: t.type + " transfer from " + t.from,
                  url: t.source,
                }))
              : res.locals.news.filter((n: any) =>
                  n.category
                    .toLowerCase()
                    .includes(req.path === "/injuries" ? "injur" : "transfer"),
                ),
    ),
  );
  return r;
}
