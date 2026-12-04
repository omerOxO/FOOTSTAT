import { seedEditorial } from "../backend/src/archive-seed";
import EmbeddedPostgres from "embedded-postgres";
import { spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { once } from "node:events";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import {
  importArchive,
  readProviderSnapshot,
  syncProvider,
  type FootballProvider,
} from "../backend/src/provider";
import { archive } from "../backend/src/catalog";
import express from "express";
import { accounts } from "../backend/src/accounts";
const sock = createServer().listen(0, "127.0.0.1");
await once(sock, "listening");
const port = (sock.address() as { port: number }).port;
await new Promise<void>((resolve) => sock.close(() => resolve()));
const databaseDir = mkdtempSync(path.join(tmpdir(), "fiq-test-"));
const password = randomBytes(24).toString("hex"),
  pg = new EmbeddedPostgres({
    databaseDir,
    user: "football",
    password,
    port,
    persistent: true,
    onLog: () => {},
    onError: () => {},
  });
await pg.initialise();
await pg.start();
let db: PrismaClient | undefined;
try {
  process.env.DATABASE_URL =
    "postgresql://football:" + password + "@127.0.0.1:" + port + "/postgres";
  const m = spawnSync(
    process.execPath,
    [
      "node_modules/prisma/build/index.js",
      "migrate",
      "deploy",
      "--schema",
      "backend/prisma/schema.prisma",
    ],
    { encoding: "utf8" },
  );
  assert.equal(m.status, 0, m.stderr);
  db = new PrismaClient();
  await importArchive(db, archive);
  await importArchive(db, archive.slice(0, 20));
  await seedEditorial(db);
  await seedEditorial(db);
  assert.equal(await db.teamSocial.count(), 13);
  assert.equal(await db.prediction.count(), 1472);
  assert.equal(await db.fixture.count(), archive.length);
  assert.equal((await readProviderSnapshot(db)).matches.length, 0);
  const stamp = new Date().toISOString();
  const fixture = {
    fixture: {
      id: 100,
      date: stamp,
      venue: { id: null, name: null, city: null },
      status: { short: "2H", elapsed: 62 },
    },
    league: { id: 39, name: "Test league", season: 2024, round: "Test round" },
    teams: { home: { id: 1, name: "Test A" }, away: { id: 2, name: "Test B" } },
    goals: { home: 1, away: 1 },
  };
  const provider: FootballProvider = {
    catalogue: async () => ({
      stale: false,
      fetchedAt: stamp,
      data: [
        {
          league: { id: 39, name: "Test league", type: "League" },
          country: { name: "Test country" },
          seasons: [{ year: 2024, current: true, coverage: {} }],
        },
      ],
    }),
    fixtures: async () => ({ stale: false, fetchedAt: stamp, data: [fixture] }),
  };
  await syncProvider(db, provider);
  const initial = await readProviderSnapshot(db);
  assert.equal(initial.matches[0].minute, 62);
  assert.equal(initial.matches[0].status, "live");
  assert.equal(initial.stale, false);
  await syncProvider(db, {
    ...provider,
    fixtures: async () => {
      throw Error("simulated upstream outage");
    },
  });
  const delayed = await readProviderSnapshot(db);
  assert.equal(delayed.matches[0].hg, 1);
  assert.equal(delayed.stale, true);
  assert.equal(delayed.syncedAt, initial.syncedAt);
  const server = express()
    .use(express.json())
    .use("/api", accounts(db))
    .listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const url =
      "http://127.0.0.1:" +
      (server.address() as { port: number }).port +
      "/api/";
    let cookie = "";
    async function request(
      endpoint: string,
      method = "GET",
      payload?: unknown,
    ) {
      const r = await fetch(url + endpoint, {
        method,
        headers: { "content-type": "application/json", cookie },
        body: payload ? JSON.stringify(payload) : undefined,
      });
      if (r.headers.get("set-cookie"))
        cookie = r.headers.get("set-cookie")!.split(";")[0];
      return { status: r.status, data: await r.json() };
    }
    const credentials = {
      email: "test@example.test",
      password: randomBytes(12).toString("hex"),
    };
    assert.equal((await request("favourites")).status, 401);
    assert.equal(
      (await request("auth/register", "POST", credentials)).status,
      200,
    );
    assert.equal((await request("auth/me")).data.email, credentials.email);
    const fav = { kind: "players", entityId: "bukayo-saka", saved: true };
    await request("favourites", "PUT", fav);
    await request("favourites", "PUT", fav);
    assert.equal((await request("favourites")).data.length, 1);
    assert.equal(
      (
        await request("preferences", "PUT", {
          theme: "light",
          notifications: true,
        })
      ).status,
      200,
    );
    await request("auth/logout", "POST");
    assert.equal((await request("auth/me")).data, null);
    assert.equal(
      (
        await request("auth/login", "POST", {
          ...credentials,
          password: "incorrect123",
        })
      ).status,
      401,
    );
    assert.equal(
      (await request("auth/login", "POST", credentials)).status,
      200,
    );
    assert.equal((await request("auth/me")).data.theme, "light");
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  console.log(
    "PostgreSQL migrations, full archive import, idempotence, auth and preferences passed.",
  );
} finally {
  await db?.$disconnect();
  await pg.stop();
  if (
    path.dirname(databaseDir) === tmpdir() &&
    path.basename(databaseDir).startsWith("fiq-test-")
  ) {
    const { rm } = await import("node:fs/promises");
    await rm(databaseDir, {
      recursive: true,
      force: true,
      maxRetries: 12,
      retryDelay: 250,
    });
  }
}
