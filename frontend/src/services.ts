import { useQuery } from "@tanstack/react-query";
export async function api<T = any>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const r = await fetch("/api/" + path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json();
  if (!r.ok) throw Error(j.error || "Connection failed");
  return j;
}
export function useApi<T = any>(path: string) {
  return useQuery<T>({
    queryKey: [path],
    queryFn: () => api<T>(path),
    staleTime: 30000,
    refetchInterval:
      path === "overview" || (path.startsWith("matches")||path.startsWith("predictions")) ? 20000 : (path.startsWith("players")||path==="player-watch")?120000:path.startsWith("news")?300000:false,
    retry: 1,
  });
}
export type Game = {
  id: string;
  competition: string;
  season: string;
  home: string;
  away: string;
  date: string;
  hg: number | null;
  ag: number | null;
  round: string;
  status: string;
  venue?: string;
  minute?: number;
  homeLogo?: string;
  awayLogo?: string;
};
export const href = (kind: string, id: string) =>
  "/" + kind + "/" + encodeURIComponent(id);
export const short = (s: string) =>
  s.replace(/\s+(FC|CF|AFC)$/, "").replace(/^FC /, "");
export const date = (s: string, long = false) =>
  new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: long ? "long" : "short",
    ...(long ? { year: "numeric" as const } : {}),
    ...(s.length === 10 ? { timeZone: "UTC" } : {}),
  }).format(new Date(s));
export const time = (s: string) =>
  s.length > 10
    ? new Intl.DateTimeFormat(undefined, {
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(s))
    : "Time TBC";
export const regions: Record<string, string> = {
  "Premier League": "England",
  "La Liga": "Spain",
  "Serie A": "Italy",
  Bundesliga: "Germany",
  "Ligue 1": "France",
};
