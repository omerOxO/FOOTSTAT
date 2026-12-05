import type { RequestHandler } from "express";
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
const hosts = new Set([
  "a.espncdn.com",
  "media.api-sports.io",
  "media-1.api-sports.io",
  "media-2.api-sports.io",
  "media-3.api-sports.io",
]);
const imageTypes: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};
export const media: RequestHandler = async (req, res) => {
  let url: URL;
  try {
    url = new URL(String(req.query.src));
  } catch {
    return void res.sendStatus(400);
  }
  const ext = url.pathname.split(".").pop()?.toLowerCase() || "";
  if (
    url.protocol !== "https:" ||
    url.port ||
    url.username ||
    url.password ||
    !hosts.has(url.hostname) ||
    !imageTypes[ext]
  )
    return void res.sendStatus(400);
  const dir = path.resolve(".football-iq/media"),
    file = path.join(dir, createHash("sha256").update(url.href).digest("hex"));
  let old: Buffer | undefined;
  try {
    old = await readFile(file);
    if ((await stat(file)).mtimeMs > Date.now() - 86400000) {
      res
        .type(imageTypes[ext])
        .set("Cache-Control", "public,max-age=86400")
        .send(old);
      return;
    }
  } catch {}
  try {
    const r = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (
      !r.ok ||
      r.headers.get("content-type")?.split(";")[0] !== imageTypes[ext]
    )
      throw Error();
    const chunks: Buffer[] = [];
    let bytes = 0;
    for await (const chunk of r.body as any) {
      bytes += chunk.length;
      if (bytes > 4 * 1024 * 1024) throw Error();
      chunks.push(Buffer.from(chunk));
    }
    const body = Buffer.concat(chunks);
    await mkdir(dir, { recursive: true });
    const tmp = file + "." + crypto.randomUUID();
    await writeFile(tmp, body);
    await rename(tmp, file);
    res
      .type(imageTypes[ext])
      .set("Cache-Control", "public,max-age=86400")
      .send(body);
  } catch {
    if (old) res.type(imageTypes[ext]).send(old);
    else res.sendStatus(503);
  }
};
