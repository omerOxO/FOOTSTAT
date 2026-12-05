import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
const leagues = ["eng.1", "esp.1", "ita.1", "ger.1", "fra.1"];
let db: DatabaseSync;
function store() {
  if (!db) {
    mkdirSync(".football-iq", { recursive: true });
    db = new DatabaseSync(".football-iq/players.sqlite");
    db.exec(
      "PRAGMA journal_mode=WAL;CREATE TABLE IF NOT EXISTS marks(name TEXT PRIMARY KEY,url TEXT NOT NULL);CREATE TABLE IF NOT EXISTS squads(team TEXT PRIMARY KEY,league TEXT,updated TEXT,payload TEXT);CREATE TABLE IF NOT EXISTS evidence(id TEXT PRIMARY KEY,player TEXT,payload TEXT)",
    );
  }
  return db;
}
let saved: { time: number; rows: any[] } | undefined;
export function players() {
  if (saved && Date.now() - saved.time < 5000) return saved.rows;
  const rows = store()
    .prepare("SELECT payload FROM squads")
    .all()
    .flatMap((r) => JSON.parse(String(r.payload)));
  saved = { time: Date.now(), rows };
  return rows;
}
export function history(id: string) {
  return store()
    .prepare(
      "SELECT payload FROM evidence WHERE player=? ORDER BY rowid DESC LIMIT 50",
    )
    .all(id)
    .map((r) => JSON.parse(String(r.payload)));
}
function normalize(a: any, d: any, fetchedAt: string) {
  const stats: Record<string, number> = {};
  for (const group of a.statistics?.splits?.categories || [])
    for (const s of group.stats || [])
      if (typeof s.value === "number") stats[s.displayName] = s.value;
  const evidence = (a.injuries || []).map((i: any) => {
    const raw = String(
      i.status?.description || i.status?.name || i.status || "",
    );
    const reason = i.details?.type || i.type?.description || raw;
    const status = /suspend/i.test(raw + " " + reason)
      ? "Suspended"
      : /doubt|question/i.test(raw)
        ? "Doubtful"
        : /out|injur/i.test(raw)
          ? "Injured"
          : /return/i.test(raw)
            ? "Returning"
            : "Unknown";
    return {
      status,
      reason: typeof reason === "string" ? reason : raw,
      date: i.date || null,
      reportedReturn: i.details?.returnDate || null,
      source: "ESPN",
      verification: "Reported",
      fetchedAt,
    };
  });
  return {
    id: "espn-player-" + a.id,
    name: a.displayName,
    club: d.team.displayName,
    country: a.citizenship,
    position: a.position?.displayName,
    photo: a.headshot?.href,
    shirt: a.jersey,
    born: a.dateOfBirth?.slice(0, 10),
    height: a.displayHeight,
    season: d.season?.displayName || d.season?.year,
    stats,
    career: [],
    fetchedAt,
    availability: evidence[0] || {
      status: "Unknown",
      reason: "No current structured availability report.",
      fetchedAt,
    },
    evidence,
  };
}
async function fetchData(url: string) {
  const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw Error("ESPN " + r.status);
  return r.json();
}
export function startSquads() {
  let busy = false;
  async function run() {
    if (busy) return;
    busy = true;
    try {
      for (const league of leagues) {
        const base =
          "https://site.api.espn.com/apis/site/v2/sports/soccer/" + league;
        const list = await fetchData(base + "/teams?limit=100");
        const l = list.sports?.[0]?.leagues?.[0];
        if (l?.logos?.[0]?.href && l.name)
          store()
            .prepare("INSERT OR REPLACE INTO marks VALUES(?,?)")
            .run(l.name, l.logos[0].href);
        for (const { team } of l?.teams || []) {
          if (team.logos?.[0]?.href && team.displayName)
            store()
              .prepare("INSERT OR REPLACE INTO marks VALUES(?,?)")
              .run(team.displayName, team.logos[0].href);
          const key = league + ":" + team.id;
          const last = store()
            .prepare("SELECT updated FROM squads WHERE team=?")
            .get(key);
          if (last && Date.now() - Date.parse(String(last.updated)) < 300000)
            continue;
          try {
            const d = await fetchData(base + "/teams/" + team.id + "/roster");
            if (!Array.isArray(d.athletes) || !d.team?.displayName) continue;
            const updated = new Date().toISOString(),
              squad = d.athletes.map((a: any) => normalize(a, d, updated));
            store()
              .prepare("INSERT OR REPLACE INTO squads VALUES(?,?,?,?)")
              .run(key, league, updated, JSON.stringify(squad));
            for (const p of squad)
              for (const e of p.evidence)
                store()
                  .prepare("INSERT OR IGNORE INTO evidence VALUES(?,?,?)")
                  .run(
                    JSON.stringify([p.id, e.status, e.reason, e.date]),
                    p.id,
                    JSON.stringify(e),
                  );
          } catch {}
          await new Promise((r) => setTimeout(r, 350));
        }
      }
    } catch (e) {
      console.warn("Roster feed temporarily unavailable");
    } finally {
      busy = false;
    }
  }
  void run();
  const timer = setInterval(run, 300000);
  timer.unref();
  return () => clearInterval(timer);
}

export function marks() {
  return Object.fromEntries(
    store()
      .prepare("SELECT * FROM marks")
      .all()
      .map((r) => [r.name, r.url]),
  );
}
