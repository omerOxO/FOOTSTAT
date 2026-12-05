import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
const leagues = ["eng.1", "esp.1", "ger.1", "ita.1", "fra.1"];
export function scoreboard() {
  mkdirSync(".football-iq", { recursive: true });
  const db = new DatabaseSync(".football-iq/scoreboard.sqlite");
  db.exec(
    "PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS feeds(league TEXT PRIMARY KEY,updated TEXT NOT NULL,payload TEXT NOT NULL)",
  );
  const save = db.prepare(
    "INSERT INTO feeds VALUES(?,?,?) ON CONFLICT(league) DO UPDATE SET updated=excluded.updated,payload=excluded.payload",
  );
  async function refresh(league: string) {
    const response = await fetch(
      "https://site.api.espn.com/apis/site/v2/sports/soccer/" +
        league +
        "/scoreboard",
      { signal: AbortSignal.timeout(15000) },
    );
    if (!response.ok) throw Error(String(response.status));
    const data = await response.json();
    if (!Array.isArray(data.events)) throw Error("Invalid scoreboard");
    const matches = data.events.map((e: any) => {
      const c = e.competitions[0],
        side = (which: string) => {
          const s = c.competitors.find((s: any) => s.homeAway === which);
          return {
            name: s.team.displayName,
            crest: s.team.logo,
            score: c.status.type.state === "pre" ? null : s.score,
          };
        };
      return {
        id: e.id,code:league,season:String(e.season?.year||data.season?.year||""),minute:c.status.type.state==="in"?parseInt(c.status.displayClock)||null:null,venue:c.venue?.fullName,leagueLogo:data.leagues[0].logos?.[0]?.href,
        date: e.date,
        league: data.leagues[0].name,
        home: side("home"),
        away: side("away"),
        status: c.status.type.state,
        detail: c.status.type.shortDetail,
        url: e.links?.find((l: any) =>
          l.href?.startsWith("https://www.espn.com/"),
        )?.href,
      };
    });
    save.run(league, new Date().toISOString(), JSON.stringify(matches));
  }
  const sync = () =>
    Promise.allSettled(leagues.map(refresh)).then((results) =>
      results.forEach((r, i) => {
        if (r.status === "rejected")
          console.warn(
            "Scoreboard refresh failed",
            leagues[i],
            r.reason.message,
          );
      }),
    );
  void sync();
  const timer = setInterval(sync, 60000);
  timer.unref();
  return () =>
    db
      .prepare("SELECT * FROM feeds ORDER BY league")
      .all()
      .map((row) => ({
        league: row.league,
        updated: row.updated,
        matches: JSON.parse(String(row.payload)),
      }));
}
