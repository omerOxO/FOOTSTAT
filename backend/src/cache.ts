import { createHash } from "node:crypto";
import Redis from "ioredis";
import type { PrismaClient } from "@prisma/client";
import { readProviderSnapshot } from "./provider";
type Snapshot = Awaited<ReturnType<typeof readProviderSnapshot>>;
let redis: Redis | undefined,
  memory: { value: Snapshot; expires: number } | undefined,
  pending: Promise<Snapshot> | undefined;
export async function liveSnapshot(db: PrismaClient) {
  if (memory && memory.expires > Date.now()) return memory.value;
  if (!pending)
    pending = load(db).finally(() => {
      pending = undefined;
    });
  return pending;
}
async function load(db: PrismaClient) {
  if (process.env.REDIS_URL && !redis) {
    redis = new Redis(process.env.REDIS_URL, {
      maxRetriesPerRequest: 0,
      enableOfflineQueue: false,
    });
    redis.on("error", () => {});
  }
  const key =
    "football-iq:snapshot:" +
    createHash("sha256")
      .update(process.env.DATABASE_URL || "")
      .digest("hex")
      .slice(0, 16);
  if (redis?.status === "ready") {
    try {
      const hit = await redis.get(key);
      if (hit) {
        const value = JSON.parse(hit) as Snapshot;
        memory = { value, expires: Date.now() + 3000 };
        return value;
      }
    } catch {
      /* PostgreSQL remains available on cache failure. */
    }
  }
  let value: Snapshot;
  try {
    value = await readProviderSnapshot(db);
  } catch (error) {
    if (!memory) throw error;
    return {...memory.value, stale:true, error:"Provider storage temporarily unavailable"};
  }
  memory = { value, expires: Date.now() + 5000 };
  if (redis?.status === "ready")
    await redis.set(key, JSON.stringify(value), "EX", 10).catch(() => {});
  return value;
}
