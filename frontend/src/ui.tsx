import { Link } from "react-router-dom";
import {
  Star,
  CalendarDays,
  Clock3,
  Shield,
  Activity,
  Trophy,
  ChevronRight,
  AlertCircle,
} from "lucide-react";
import { short, href, date, time, type Game } from "./services";
import { useStore } from "./state";
import { Slot } from "@radix-ui/react-slot";
import type { ButtonHTMLAttributes, ReactNode } from "react";
export function Button({
  asChild = false,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return <Comp className={"button " + className} {...props} />;
}
export function Save({ kind, id }: { kind: string; id: string }) {
  const { favs, toggle } = useStore(),
    saved = favs.some((f) => f.kind === kind && f.entityId === id);
  return (
    <button
      className={"icon " + (saved ? "saved" : "")}
      aria-label={(saved ? "Remove from" : "Add to") + " favourites"}
      aria-pressed={saved}
      onClick={() => toggle(kind, id)}
    >
      <Star size={17} fill={saved ? "currentColor" : "none"} />
    </button>
  );
}
const tones = [
  ["Arsenal", "#ed3247"],
  ["Liverpool", "#bd2549"],
  ["Chelsea", "#3878d6"],
  ["Newcastle", "#737f8e"],
  ["West Ham", "#a84068"],
  ["Manchester United", "#e74b42"],
  ["Tottenham", "#62759b"],
  ["Crystal Palace", "#506cc7"],
  ["Manchester City", "#71b4d7"],
  ["Barcelona", "#a33b71"],
  ["Madrid", "#947640"],
  ["Bayern", "#c74045"],
];
export function Crest({ name, logo }: { name: string; logo?: string }) {
  if (logo)
    return <img className="clublogo" alt="" loading="lazy" src={logo} />;
  const tone =
    tones.find(([s]) => name.includes(s))?.[1] ||
    ["#597e9e", "#4d9c84", "#8d66a5"][name.length % 3];
  const ab = short(name)
    .split(" ")
    .map((s) => s[0])
    .join("")
    .slice(0, 3);
  return (
    <span className="crest" aria-hidden style={{ backgroundColor: tone }}>
      {ab.length === 1 ? short(name).slice(0, 3).toUpperCase() : ab}
    </span>
  );
}
const leagueStyles: Record<string, ReactNode> = {
  "Premier League": <Trophy />,
  "La Liga": <span>LL</span>,
  Bundesliga: <Activity />,
  "Serie A": <span>A</span>,
  "Ligue 1": <span>L1</span>,
};
export function LeagueMark({ name }: { name: string }) {
  return (
    <span className={"league-mark l" + Object.keys(leagueStyles).indexOf(name)}>
      {leagueStyles[name] || <Trophy />}
    </span>
  );
}
export function Header({
  kicker,
  title,
  children,
}: {
  kicker?: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        {kicker && <div className="eyebrow">{kicker}</div>}
        <h1>{title}</h1>
      </div>
      {children}
    </div>
  );
}
export function Section({
  title,
  link,
  to,
}: {
  title: string;
  link?: string;
  to?: string;
}) {
  return (
    <div className="section-title">
      <h2>{title}</h2>
      {to && (
        <Link to={to}>
          {link || "View all"} <ChevronRight size={14} />
        </Link>
      )}
    </div>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <Shield size={24} />
      <span>{children}</span>
    </div>
  );
}
export function QueryState({ query }: { query: any }) {
  return query.isError ? (
    <div role="alert" className="empty">
      <AlertCircle />
      {query.error?.message}
      <button onClick={() => query.refetch()}>Retry</button>
    </div>
  ) : (
    <div aria-label="Loading" role="status" className="skeleton" />
  );
}
export function MatchRows({ matches }: { matches: Game[] }) {
  if (!matches.length) return <Empty>No matches in this selection.</Empty>;
  return (
    <div className="matchrows">
      {matches.map((m) => (
        <div className="matchrow" key={m.id}>
          <Link to={href("matches", m.id)}>
            <span className="match-time">
              {date(m.date)}
              <small>
                {m.status === "finished"
                  ? "Full time"
                  : m.status === "live"
                    ? "Live " + (m.minute != null ? m.minute + "′" : "")
                    : time(m.date)}
              </small>
            </span>
            <span className="pair">
              <span>
                <Crest name={m.home} logo={m.homeLogo} />
                {short(m.home)}
              </span>
              <span>
                <Crest name={m.away} logo={m.awayLogo} />
                {short(m.away)}
              </span>
            </span>
            <b>
              {m.hg ?? "–"}
              <br />
              {m.ag ?? "–"}
            </b>
          </Link>
          <Save kind="matches" id={m.id} />
        </div>
      ))}
    </div>
  );
}
export function Meta({ m }: { m: Game }) {
  return (
    <div className="metadata">
      <span>
        <CalendarDays size={14} />
        {date(m.date, true)}
      </span>
      <span>
        <Clock3 size={14} />
        {time(m.date)}
      </span>
    </div>
  );
}
export function Table({
  rows,
  compact = false,
}: {
  rows: any[];
  compact?: boolean;
}) {
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {(compact
              ? ["#", "Club", "P", "GD", "Pts"]
              : [
                  "#",
                  "Club",
                  "P",
                  "W",
                  "D",
                  "L",
                  "GF",
                  "GA",
                  "GD",
                  "Pts",
                  "Form",
                ]
            ).map((v) => (
              <th key={v}>{v}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.team}>
              <td>{i + 1}</td>
              <td>
                <Link className="teamlink" to={href("teams", r.team)}>
                  <Crest name={r.team} />
                  {short(r.team)}
                </Link>
              </td>
              {(compact
                ? [r.p, r.gd, r.pts]
                : [r.p, r.w, r.d, r.l, r.gf, r.ga, r.gd, r.pts]
              ).map((v, j) => (
                <td key={j}>{v}</td>
              ))}
              {!compact && <td>{r.form.join(" ")}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
