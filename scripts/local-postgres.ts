import "dotenv/config";
import EmbeddedPostgres from "embedded-postgres";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import { importArchive } from "../backend/src/provider";
const dir = ".football-iq";
mkdirSync(dir, { recursive: true });
const databaseDir = dir + "/postgres",
  file = dir + "/local-db.json";
const config = existsSync(file)
  ? JSON.parse(readFileSync(file, "utf8"))
  : {
      password: randomBytes(30).toString("hex"),
      key: randomBytes(32).toString("hex"),
    };
if (!existsSync(file))
  writeFileSync(file, JSON.stringify(config), { mode: 0o600 });
const pg = new EmbeddedPostgres({
  databaseDir,
  user: "football",
  password: config.password,
  port: 5447,
  persistent: true,
  onLog: () => {},
  onError: () => {},
});
if (!existsSync(databaseDir + "/PG_VERSION")) await pg.initialise();
await pg.start();
process.env.DATABASE_URL =
  "postgresql://football:" + config.password + "@127.0.0.1:5447/postgres";
const m = spawnSync(
  process.execPath,
  [
    "node_modules/prisma/build/index.js",
    "migrate",
    "deploy",
    "--schema",
    "backend/prisma/schema.prisma",
  ],
  { stdio: "inherit" },
);
if (m.status !== 0) throw Error("Migration failed");
const db = new PrismaClient();
async function sync() {
  const rows = JSON.parse(
    readFileSync(dir + "/live-history/matches.json", "utf8"),
  );
  await importArchive(db, rows, "espn");
  console.log("Stored provider results", rows.length);
}
await sync();
const reportFile =
  dir + "/live-history/evaluation-" + (process.env.SEQ_LEN || "30") + ".json";
async function registerModel() {
  if (existsSync(reportFile)) {
    const report = JSON.parse(readFileSync(reportFile, "utf8"));
    const fields = {
      trainedAt: new Date(report.createdAt),
      dataCutoff: new Date(report.splits.validation.last),
      evaluation: report,
    };
    await db.modelVersion.upsert({
      where: { id: report.version },
      create: { id: report.version, ...fields },
      update: fields,
    });
  }
}
await registerModel();
async function python(script: string, env: NodeJS.ProcessEnv = process.env) {
  await new Promise<void>((resolve, reject) => {
    const child = spawn("python", [script], {
      env,
      stdio: "inherit",
      windowsHide: true,
    });
    child.once("error", reject);
    child.once("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(script + " failed: " + code)),
    );
  });
}
let refreshing = false;
let nextTraining = 0;
setInterval(async () => {
  if (refreshing) return;
  refreshing = true;
  try {
    await python("data/refresh_current.py");
    await sync();
    if (Date.now() >= nextTraining) {
      await python("ml-service/retrain.py", {
        ...process.env,
        MODEL_MODE: "current",
        DATA_DIR: dir + "/live-history",
      });
      await registerModel();
      nextTraining = Date.now() + 7 * 86400000;
    }
  } catch (error) {
    console.error("Provider history job failed", error);
  } finally {
    refreshing = false;
  }
}, 6 * 3600000);
process.once("SIGINT", async () => {
  await db.$disconnect();
  await pg.stop();
  process.exit(0);
});
