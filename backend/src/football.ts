import {currentReports,licensedAvailability} from "./availability";
import {results as storedResults,forecast} from "./live-model";
import {marks,players as rosterPlayers,history as statusHistory} from "./rosters";
import {espnDetail} from "./espn-detail";
import { cachedUpdates } from "./updates";
import { providerPlayer } from "./player-profile";
import { liveSnapshot } from "./cache";
import { currentNews } from "./news";
import { Router } from "express";
import type { PrismaClient } from "@prisma/client";
import {table,sameTeam,type Match} from "./domain";
const replay=process.env.APP_MODE==="replay";
const archive=replay?await import("./catalog"):null;
const international=archive?.international||[],archiveMatches=archive?.archiveMatches||[],cutoff=archive?.cutoff||"",season=archive?.season||"",predictions=archive?.predictions||{};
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
export function football(db?: PrismaClient,scores:()=>{updated:unknown,matches:any[]}[]=()=>[]) {
  const r = Router();
  const source=archive?.readData<any>("source",{})||{};
 const editorial=archive?.editorial||{players:[],news:[],credits:[],socials:[],transfers:[]};
 const live = !replay && !!db && !!process.env.API_FOOTBALL_KEY;
  r.use(async (_req, res, next) => {
    const snapshot = live ? await liveSnapshot(db!) : null;
    let historyUnavailable = false;
    const feeds=replay||live?[]:scores();
    res.locals.news = !replay
      ? currentNews().stories
      : editorial.news.filter((n) => n.date.slice(0, 10) <= cutoff);
    res.locals.matches = snapshot ? snapshot.matches : replay?archiveMatches:feeds.flatMap(f=>f.matches.map(m=>({id:"espn-"+m.id,competition:m.league,season:m.season||"Current feed",code:m.code,minute:m.minute,venue:m.venue,leagueLogo:m.leagueLogo,date:m.date,round:m.detail,home:m.home.name,away:m.away.name,homeLogo:m.home.crest,awayLogo:m.away.crest,hg:m.home.score==null?null:Number(m.home.score),ag:m.away.score==null?null:Number(m.away.score),status:({pre:"upcoming",post:"finished",in:"live"} as Record<string,string>)[m.status]||"other",syncedAt:f.updated})));
    if(!live&&!replay&&db){const current=res.locals.matches,ids=new Set(current.map((m:any)=>m.id));res.locals.matches=[...current,...(await storedResults(db).catch(() => { historyUnavailable = true; return []; })).filter(m=>!ids.has(m.id)).reverse()]}
    if(!replay){const briefs=(res.locals.matches as any[]).filter(m=>m.status==="finished"&&m.hg!=null&&m.ag!=null).slice(0,100).map(m=>({id:"result-"+m.id,headline:m.home+" "+m.hg+"–"+m.ag+" "+m.away,summary:"Full-time result in "+m.competition+".",category:"Performance",status:"Confirmed",date:m.date,dateMeaning:"Match date",fetchedAt:m.syncedAt,publisher:live?"API-Football":"ESPN",reliability:"Structured match result",teams:[m.home,m.away],players:[],matchId:m.id,competition:m.competition}));res.locals.news=[...res.locals.news,...briefs]}
    if(!live&&!replay){const roster=rosterPlayers(),counts=new Map<string,number>();for(const p of roster)counts.set(p.name,(counts.get(p.name)||0)+1);
 res.locals.news=res.locals.news.map((n:any)=>{if(n.matchId)return n;const txt=(n.headline+" "+n.summary).toLocaleLowerCase();return {...n,players:roster.filter(p=>counts.get(p.name)===1&&p.name.includes(" ")&&txt.includes(p.name.toLocaleLowerCase())).map(p=>p.id)}})}
    res.locals.meta = {
      mode: replay?"archive":"provider",
      date: !replay ? new Date().toISOString().slice(0, 10) : cutoff,
      season: !replay ? "Current" : season,
      source: replay?"OpenFootball":live?"API-Football":"ESPN",
      syncedAt: live ? snapshot?.syncedAt || null : replay?source.retrievedAt:feeds.map(f=>String(f.updated)).sort()[0]||null,
      stale: historyUnavailable || snapshot?.stale || (!live && !replay && (!feeds.length || feeds.some(f => Date.now()-Date.parse(String(f.updated)) > 120000))),
      error: historyUnavailable ? 'Match history temporarily unavailable' : snapshot?.error || null,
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
        const snap = live ? await liveSnapshot(db!) : replay?null:{syncedAt:scores().map(f=>String(f.updated)).sort().at(-1)};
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
      ms = all.filter((m) => !replay || m.season === season),
      up = sortUpcoming(ms),
      day = up.filter((m) => m.date.startsWith(meta.date)),
      eng = day.filter((m) => m.competition === "Premier League");
    const hero =
      (!replay ? up : eng.filter((m) => m.home.includes("Arsenal")))[0] ||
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
      ...(!live&&!replay?rosterPlayers():editorial.players).map((p) => ({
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
        : replay?{ events: (m as any).events || [] }:await espnDetail((m as any).code,m.id.slice(5),m.status==="live"),
      h2h: sortResults(
        ms.filter(
          (x) =>
            x.date < m.date &&
            [x.home, x.away].includes(m.home) &&
            [x.home, x.away].includes(m.away),
        ),
      ).slice(0, 10),
      prediction: replay ? replayPrediction(m) : null,
    });
  });
  r.get("/predictions/:id", async (req, res) => {
    const m = (res.locals.matches as Match[]).find(
      (m) => m.id === req.params.id,
    );
    if (!m) return void res.status(404).json({ error: "Match unavailable" });
    res.json(replay?replayPrediction(m)||{available:false,reason:"Replay forecast unavailable."}:await forecast(db,m,live?"api-football":"espn"));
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
        : replay?distinct(international.flatMap((m) => [m.home, m.away])):[],
    ),
  );
  r.get(["/leagues", "/competitions", "/teams", "/seasons"], (req, res) => {
    const ms: Match[] = res.locals.matches;
    res.json(
      distinct(
        req.path === "/teams"
          ? ms
              .filter((m) => !replay || m.season === season)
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
        scorers:!replay&&!live?rosterPlayers().filter(p=>scope.some(m=>m.home===p.club||m.away===p.club)&&typeof p.stats["Total Goals"]==="number"&&String(p.season).includes(chosen)).sort((a,b)=>b.stats["Total Goals"]-a.stats["Total Goals"]).slice(0,25):[],
        standings:!replay&&!live&&!db?[]:
          normalizedGroups?.length === 1 ? normalizedGroups[0] : standings,
        squad:
          provider?.players.map((p) => ({
            ...p,
            club: id,
            shirt: p.number,
            country: p.nationality || "",
            season: chosen,
          })) || (!replay&&!live?rosterPlayers():editorial.players).filter((p) => sameTeam(p.club, id)),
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
  r.get("/media-map",(_req,res)=>{const map=replay||live?{}:marks();for(const m of res.locals.matches){if(m.homeLogo)map[m.home]=m.homeLogo;if(m.awayLogo)map[m.away]=m.awayLogo;if(m.leagueLogo)map[m.competition]=m.leagueLogo}res.json(map)});
  r.get("/player-watch",async (_req,res)=>res.json(live ? currentReports(await licensedAvailability(db!)) : !replay ? rosterPlayers().filter(p=>p.availability?.status!=="Unknown") : []));
  r.get("/players", async (_req, res) => {
    const known = live
      ? await db!.player.findMany({
          where: { aliases: { some: { provider: "api-football" } } },
          orderBy: { name: "asc" },
          take: 500,
        })
      : [];
    res.json([
      ...(!live&&!replay?rosterPlayers():editorial.players),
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
    const p = (!live&&!replay?rosterPlayers():editorial.players).find((p) => p.id === req.params.id);
    if (!p && live) {
      const year = Number(
        req.query.season ||
          process.env.API_FOOTBALL_SEASON ||
          res.locals.matches[0]?.season ||
          new Date().getUTCFullYear(),
      );
      const profile = await providerPlayer(db!, String(req.params.id), year);
      if (profile) {
        const reports = await licensedAvailability(db!, profile.id);
        return void res.json({...profile, availability:currentReports(reports)[0]?.availability,
          statusHistory:reports.map(r=>r.availability), news:res.locals.news.filter((n:any)=>n.players?.includes(profile.id))});
      }
    }
    if (!p) return void res.status(404).json({ error: "Player unavailable" });
    res.json({
      ...p,
      statusHistory:!replay&&!live?statusHistory(p.id):[],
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
  r.get("/news/:id", async (req,res)=>{
    const id=req.params.id;
    let story=res.locals.news.find((n:any)=>n.id===id);
    if(!story && live)story=(await cachedUpdates(db!,"transfers")).find(n=>n.id===id);
    if(!story && replay)story=editorial.transfers.find((n:any)=>n.id===id);
    if(!story)return void res.status(404).json({error:"Article unavailable"});
    const related=res.locals.news.filter((n:any)=>n.id!==id && (
      n.matchId && n.matchId===story.matchId ||
      n.players?.some((p:string)=>story.players?.includes(p)) ||
      n.teams?.some((t:string)=>story.teams?.includes(t)))).slice(0,4);
    res.json({...story,related});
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
