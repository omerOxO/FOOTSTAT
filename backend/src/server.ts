import "dotenv/config";
import {scheduleForecasts} from "./forecast-jobs";
import {forecast} from "./live-model";
import {liveSnapshot} from "./cache";
import {startSquads} from "./rosters";
import {media} from "./media";
import {scoreboard} from "./scoreboard";
import { startNews } from "./news";
import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import path from "node:path";
import fs from "node:fs";
import { accounts } from "./accounts";
import { football } from "./football";
import { startProviderSync } from "./provider";
import { PrismaClient } from "@prisma/client";
const db = process.env.DATABASE_URL ? new PrismaClient() : undefined;
const app = express();
if(process.env.APP_MODE!=="replay"&&!(db&&process.env.API_FOOTBALL_KEY))startSquads();
const replay=process.env.APP_MODE==="replay";
const scores=replay || (db && process.env.API_FOOTBALL_KEY) ? ()=>[] : scoreboard();
app.disable("x-powered-by");
app.use(
  helmet({
    contentSecurityPolicy: process.argv.includes("--dev")
      ? false
      : {
          directives: {
            "img-src": ["'self'", "data:"],
            "upgrade-insecure-requests": null,
          },
        },
  }),
);
app.use(express.json({ limit: "32kb" }));
app.use(
  "/api",
  rateLimit({
    windowMs: 60000,
    limit: 240,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Too many requests" },
  }),
);
app.use("/api/auth/:action", (req, res, next) =>
  req.method === "POST" ? loginLimit(req, res, next) : next(),
);
function makeLimit() {
  return rateLimit({
    windowMs: 15 * 60000,
    limit: 30,
    message: { error: "Too many sign-in attempts" },
  });
}
const loginLimit = makeLimit();
app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.get("/api/openapi.json", (_req, res) =>
  res.sendFile(path.resolve("docs/openapi.json")),
);
app.get("/api/media",media);
app.use("/api", accounts(db));
async function deskFeeds(){
 if(replay||!db||!process.env.API_FOOTBALL_KEY)return scores();
 const snapshot=await liveSnapshot(db),groups=new Map<string,any>();
 for(const m of snapshot.matches){if(m.status!=="live"&&(Date.parse(m.date)<Date.now()-3*86400000||Date.parse(m.date)>Date.now()+7*86400000))continue;const group=groups.get(m.competition)||{league:m.competition,updated:m.syncedAt,matches:[]};group.matches.push({id:m.id,internalId:m.id,date:m.date,league:m.competition,leagueLogo:m.leagueLogo,minute:m.minute,home:{name:m.home,score:m.hg,crest:m.homeLogo},away:{name:m.away,score:m.ag,crest:m.awayLogo},status:m.status==="live"?"in":m.status==="finished"?"post":"pre",detail:m.status,source:"API-Football"});groups.set(m.competition,group)}return [...groups.values()]}
app.get("/api/scoreboard",async(_req,res)=>res.json(await deskFeeds()));
const stopForecasts=!replay&&db&&process.env.ML_SERVICE_URL?scheduleForecasts(async()=>{for(const feed of await deskFeeds())for(const m of feed.matches){if(m.status==="post")continue;await forecast(db,{id:m.internalId||"espn-"+m.id,home:m.home.name,away:m.away.name,date:m.date,competition:m.league,status:m.status==="in"?"live":"upcoming",minute:m.minute,hg:m.home.score,ag:m.away.score},m.internalId?"api-football":"espn")}}):()=>{};

app.use("/api", football(db,scores));
app.use("/api", (_req, res) =>
  res.status(404).json({ error: "Unknown API route" }),
);
if (
  !process.argv.includes("--dev") &&
  fs.existsSync("frontend/dist/index.html")
) {
  app.use(express.static("frontend/dist"));
  app.get("/{*path}", (_req, res) =>
    res.sendFile(path.resolve("frontend/dist/index.html")),
  );
} else {
  const { createServer } = await import("vite");
  const vite = await createServer({
    configFile: path.resolve("frontend/vite.config.ts"),
    server: { middlewareMode: true },
    appType: "spa",
  });
  app.use(vite.middlewares);
}
app.use(((err, req, res, next) => {
  if (
    err.code === "P2002" ||
    (err.code === "ERR_SQLITE_ERROR" &&
      String(err.message).includes("UNIQUE constraint"))
  ) {
    res.status(409).json({ error: "Record already exists" });
    return;
  }
  console.error(req.method, req.path, err.message);
  res
    .status(err.status || 500)
    .json({ error: "Request could not be completed" });
}) as express.ErrorRequestHandler);
const stopNews = !replay ? startNews() : () => {};
const stop =
  !replay && db && process.env.API_FOOTBALL_KEY ? startProviderSync(db) : undefined;
const server = app.listen(
  Number(process.env.PORT || 4000),
  process.env.HOST || "127.0.0.1",
  () =>
    console.log("FOOTSTAT listening on port " + (process.env.PORT || 4000)),
);
for (const sig of ["SIGTERM", "SIGINT"])
  process.once(sig, () => {
    void stopForecasts();stopNews();
    stop?.();
    server.close(async () => {
      await db?.$disconnect();
      process.exit(0);
    });
  });
