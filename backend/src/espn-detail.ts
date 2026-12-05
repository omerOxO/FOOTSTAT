import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
let store: DatabaseSync | undefined;
const pending = new Map<string, Promise<any>>();
export async function espnDetail(code: string, id: string, live: boolean) {
  if (
    !["eng.1", "esp.1", "ger.1", "ita.1", "fra.1"].includes(code) ||
    !/^\d+$/.test(id)
  )
    return null;
  if (!store) {
    mkdirSync(".football-iq", { recursive: true });
    store = new DatabaseSync(".football-iq/details.sqlite");
    store.exec(
      "CREATE TABLE IF NOT EXISTS detail(id TEXT PRIMARY KEY, updated TEXT NOT NULL, payload TEXT NOT NULL)",
    );
  }
  const db = store,
    old = db.prepare("SELECT * FROM detail WHERE id=?").get(id),
    cached = old
      ? { ...JSON.parse(String(old.payload)), fetchedAt: old.updated }
      : null;
  if (
    old &&
    Date.now() - Date.parse(String(old.updated)) < (live ? 20000 : 600000)
  )
    return cached;
  if (pending.has(id)) return pending.get(id);
  const load = async () => {
    try {
      const r = await fetch(
        "https://site.api.espn.com/apis/site/v2/sports/soccer/" +
          code +
          "/summary?event=" +
          id,
        { signal: AbortSignal.timeout(8000) },
      );
      if (!r.ok) throw Error();
      const d = await r.json(),
        team = (t: any) => ({ id: t?.id, name: t?.displayName || t?.name });
      const stats = (d.boxscore?.teams || [])
        .map((x: any) => ({
          team: team(x.team),
          statistics: (x.statistics || []).map((s: any) => ({
            type: s.label || s.displayName || s.name,
            value: s.displayValue ?? s.value,
          })),
        }))
        .filter((x: any) => x.statistics.length);
      const lineups = (d.rosters || [])
        .filter((x: any) => x.roster?.some((p: any) => p.starter === true))
        .map((x: any) => {
          const names = (starting: boolean) =>
            x.roster
              .filter((p: any) => p.starter === starting)
              .map((p: any) => ({ player: { name: p.athlete?.displayName } }));
          return {
            team: team(x.team),
            formation: x.formation,
            startXI: names(true),
            substitutes: names(false),
          };
        });
      const events = (d.keyEvents || []).map((e: any) => ({
        type: e.type?.text || e.text,
        minute: parseInt(e.clock?.displayValue),
        team: team(e.team),
        name: e.participants?.[0]?.athlete?.displayName,
      }));
      const data = { statistics: stats, lineups, events, source: "ESPN" },
        fetchedAt = new Date().toISOString();
      db.prepare("INSERT OR REPLACE INTO detail VALUES(?,?,?)").run(
        id,
        fetchedAt,
        JSON.stringify(data),
      );
      return { ...data, fetchedAt, stale: false };
    } catch {
      return cached ? { ...cached, stale: true } : null;
    }
  };
  const task = load().finally(() => pending.delete(id));
  pending.set(id, task);
  return task;
}
