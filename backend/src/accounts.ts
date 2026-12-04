import { Router } from "express";
import { DatabaseSync } from "node:sqlite";
import {
  randomBytes,
  createHash,
  scrypt as scryptCb,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import fs from "node:fs";
import type { PrismaClient } from "@prisma/client";
const scrypt = promisify(scryptCb),
  digest = (s: string) => createHash("sha256").update(s).digest("hex");
export function accounts(db?: PrismaClient) {
  const router = Router();
  let local: DatabaseSync;
  if (!db) {
    fs.mkdirSync(".football-iq", { recursive: true });
    local = new DatabaseSync(".football-iq/accounts.sqlite");
    local.exec(
      'PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE,passwordHash TEXT,theme TEXT DEFAULT "dark",notifications INTEGER DEFAULT 0); CREATE TABLE IF NOT EXISTS sessions(tokenHash TEXT PRIMARY KEY,userId TEXT REFERENCES users(id),expiresAt INTEGER); CREATE TABLE IF NOT EXISTS favourites(userId TEXT REFERENCES users(id),kind TEXT,entityId TEXT,PRIMARY KEY(userId,kind,entityId))'.replace(
        '"dark"',
        "'dark'",
      ),
    );
  }
  const cookie = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
  };
  router.use(async (req, res, next) => {
    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      req.headers.origin &&
      new URL(req.headers.origin).host !== req.headers.host
    )
      return void res.status(403).json({ error: "Origin rejected" });
    const token = req.headers.cookie
      ?.split("; ")
      .find((v) => v.startsWith("fiq_session="))
      ?.slice(12);
    if (token) {
      const hash = digest(token);
      const s = db
        ? await db.session.findUnique({ where: { tokenHash: hash } })
        : local.prepare("SELECT * FROM sessions WHERE tokenHash=?").get(hash);
      if (
        s &&
        new Date(s.expiresAt as string | number).getTime() > Date.now()
      ) {
        res.locals.uid = s.userId;
        res.locals.hash = hash;
      }
    }
    next();
  });
  router.post("/auth/:action", async (req, res) => {
    const action = req.params.action;
    if (action === "logout") {
      if (res.locals.hash) {
        if (db)
          await db.session.deleteMany({
            where: { tokenHash: res.locals.hash },
          });
        else
          local
            .prepare("DELETE FROM sessions WHERE tokenHash=?")
            .run(res.locals.hash);
      }
      res.clearCookie("fiq_session", cookie).json({ ok: true });
      return;
    }
    if (!["login", "register"].includes(action)) {
      res.status(404).json({ error: "Unknown action" });
      return;
    }
    const email = String(req.body.email || "")
        .trim()
        .toLowerCase(),
      pass = req.body.password;
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.length > 254 ||
      typeof pass !== "string" ||
      pass.length < 8 ||
      pass.length > 128
    ) {
      res.status(400).json({
        error: "Enter a valid email and a password of 8–128 characters.",
      });
      return;
    }
    let user = db
      ? await db.user.findUnique({ where: { email } })
      : local.prepare("SELECT * FROM users WHERE email=?").get(email);
    if (action === "register") {
      if (user) {
        res.status(409).json({ error: "Email already registered." });
        return;
      }
      const salt = randomBytes(16).toString("hex"),
        passwordHash =
          salt +
          ":" +
          ((await scrypt(pass, salt, 64)) as Buffer).toString("hex"),
        id = randomBytes(16).toString("hex");
      if (db)
        user = await db.user.create({ data: { id, email, passwordHash } });
      else {
        local
          .prepare("INSERT INTO users(id,email,passwordHash) VALUES(?,?,?)")
          .run(id, email, passwordHash);
        user = { id, email, passwordHash };
      }
    } else {
      const [salt, hash] = String(
        user?.passwordHash || "missing:" + "00".repeat(64),
      ).split(":");
      const valid = timingSafeEqual(
        (await scrypt(pass, salt, 64)) as Buffer,
        Buffer.from(hash, "hex"),
      );
      if (!user || !valid) {
        res.status(401).json({ error: "Incorrect email or password." });
        return;
      }
    }
    const token = randomBytes(32).toString("hex"),
      tokenHash = digest(token),
      expiresAt = new Date(Date.now() + 14 * 86400000),
      userId = String(user!.id);
    if (db) await db.session.create({ data: { userId, tokenHash, expiresAt } });
    else
      local
        .prepare("INSERT INTO sessions VALUES(?,?,?)")
        .run(tokenHash, userId, expiresAt.getTime());
    res
      .cookie("fiq_session", token, { ...cookie, maxAge: 14 * 86400000 })
      .json({ email });
  });
  router.get("/auth/me", async (_req, res) => {
    const id = res.locals.uid;
    if (!id) {
      res.json(null);
      return;
    }
    const user = db
      ? await db.user.findUnique({
          where: { id },
          select: { email: true, theme: true, notifications: true },
        })
      : local
          .prepare("SELECT email,theme,notifications FROM users WHERE id=?")
          .get(id);
    res.json(user);
  });
  router.use(["/favourites", "/preferences"], (_req, res, next) => {
    if (!res.locals.uid)
      return void res
        .status(401)
        .json({ error: "Sign in to synchronise your preferences." });
    next();
  });
  router.put("/preferences", async (req, res) => {
    const { theme, notifications } = req.body;
    if (
      !["light", "dark"].includes(theme) ||
      typeof notifications !== "boolean"
    )
      return void res.status(400).json({ error: "Invalid preferences" });
    if (db)
      await db.user.update({
        where: { id: res.locals.uid },
        data: { theme, notifications },
      });
    else
      local
        .prepare("UPDATE users SET theme=?,notifications=? WHERE id=?")
        .run(theme, Number(notifications), res.locals.uid);
    res.json({ ok: true });
  });
  router.get("/favourites", async (_req, res) =>
    res.json(
      db
        ? await db.favourite.findMany({ where: { userId: res.locals.uid } })
        : local
            .prepare("SELECT kind,entityId FROM favourites WHERE userId=?")
            .all(res.locals.uid),
    ),
  );
  router.put("/favourites", async (req, res) => {
    const { kind, entityId, saved } = req.body,
      userId = res.locals.uid;
    if (
      !["teams", "competitions", "players", "matches"].includes(kind) ||
      typeof entityId !== "string" ||
      entityId.length > 160 ||
      typeof saved !== "boolean"
    )
      return void res.status(400).json({ error: "Invalid favourite" });
    if (db) {
      if (saved)
        await db.favourite.upsert({
          where: { userId_kind_entityId: { userId, kind, entityId } },
          create: { userId, kind, entityId },
          update: {},
        });
      else await db.favourite.deleteMany({ where: { userId, kind, entityId } });
    } else if (saved)
      local
        .prepare("INSERT OR IGNORE INTO favourites VALUES(?,?,?)")
        .run(userId, kind, entityId);
    else
      local
        .prepare(
          "DELETE FROM favourites WHERE userId=? AND kind=? AND entityId=?",
        )
        .run(userId, kind, entityId);
    res.json({ ok: true });
  });
  return router;
}
