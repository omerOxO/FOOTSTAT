import {ProviderImage} from "./provider-image";
import { Link } from "react-router-dom";
import {
  Star,
  CalendarDays,
  Clock3,
  Shield,


  ChevronRight,
  AlertCircle,
} from "lucide-react";
import { short, href, date, time,useApi, type Game } from "./services";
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
export function Crest({name,logo}:{name:string,logo?:string}){const q=useApi("media-map");return <ProviderImage className="clublogo" src={logo||q.data?.[name]} name={name}/>}
export function LeagueMark({name}:{name:string}){const q=useApi("media-map");return <ProviderImage className="league-mark" src={q.data?.[name]} name={name}/>}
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
