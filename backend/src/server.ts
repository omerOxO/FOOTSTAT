import {scoreboard} from "./scoreboard";
import { startNews } from "./news";
import "dotenv/config";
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
const scores=scoreboard(); app.get("/api/scoreboard",(_req,res)=>res.json(scores()));
app.disable("x-powered-by");
app.use(
  helmet({
    contentSecurityPolicy: process.argv.includes("--dev")
      ? false
      : {
          directives: {
            "img-src": ["'self'", "data:", "https:"],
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
app.use("/api", accounts(db));
app.use("/api", football(db));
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
const stopNews = process.env.API_FOOTBALL_KEY ? startNews() : () => {};
const stop =
  db && process.env.API_FOOTBALL_KEY ? startProviderSync(db) : undefined;
const server = app.listen(
  Number(process.env.PORT || 4000),
  process.env.HOST || "127.0.0.1",
  () =>
    console.log("Football IQ listening on port " + (process.env.PORT || 4000)),
);
for (const sig of ["SIGTERM", "SIGINT"])
  process.once(sig, () => {
    stopNews();
    stop?.();
    server.close(async () => {
      await db?.$disconnect();
      process.exit(0);
    });
  });
