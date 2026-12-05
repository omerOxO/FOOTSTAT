import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useApi, href, date } from "./services";
import { Empty, Header, QueryState, Section } from "./ui";
export function GlowCursor() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const media = matchMedia(
      "(pointer:fine) and (hover:hover) and (prefers-reduced-motion:no-preference)",
    );
    const move = (e: PointerEvent) => {
      if (media.matches && ref.current)
        ref.current.style.transform =
          "translate(" + e.clientX + "px," + e.clientY + "px)";
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, []);
  return <div className="pointerglow" aria-hidden ref={ref} />;
}
export function PlayerWatch({ teams }: { teams?: string[] }) {
  const q = useApi("player-watch");
  const rows = (q.data || []).filter(
    (p: any) => !teams || teams.includes(p.club),
  );
  return (
    <section>
      <Section title="Player watch" />
      {!q.data ? (
        <QueryState query={q} />
      ) : rows.length ? (
        rows.slice(0, 12).map((p: any) => (
          <Link className="newscard" key={p.id} to={href("players", p.id)}>
            <small>
              {p.availability.source} · {p.availability.verification} ·{" "}
              {date(p.fetchedAt, true)}
            </small>
            <h3>
              {p.name} · {p.availability.status}
            </h3>
            <p>{p.availability.reason}</p>
          </Link>
        ))
      ) : (
        <Empty>No current sourced availability updates.</Empty>
      )}
    </section>
  );
}
export function PlayerNews() {
  const { id } = useParams(),
    q = useApi("players/" + encodeURIComponent(id!)),
    [filter, set] = useState("");
  if (!q.data) return <QueryState query={q} />;
  const news = q.data.news || [];
  return (
    <>
      <Header title={q.data.name} kicker="Player news" />
      <select
        aria-label="News category"
        value={filter}
        onChange={(e) => set(e.target.value)}
      >
        <option value="">All categories</option>
        {[...new Set<string>(news.map((s: any) => s.category))].map((c) => (
          <option key={c}>{c}</option>
        ))}
      </select>
      {news
        .filter((n: any) => !filter || n.category === filter)
        .map((n: any) => (
          <Link className="newscard" key={n.id} to={href("news", n.id)}>
            <small>
              {n.publisher} · {n.status} · {date(n.date, true)}
            </small>
            <h3>{n.headline}</h3>
          </Link>
        ))}
      {!news.length && (
        <Empty>No verified player-linked articles in the current feed.</Empty>
      )}
    </>
  );
}
export function DeskNavigation() {
  return (
    <details className="deskmenu">
      <summary>Explore FOOTSTAT</summary>
      <div>
        {[
          ["Matches", "/live"],
          ["Fixtures", "/fixtures"],
          ["Results", "/results"],
          ["Leagues", "/competitions"],
          ["News", "/news"],
          ["Players", "/players"],
          ["Predictions", "/predictions"],
          ["Stats", "/analytics"],
        ].map(([n, p]) => (
          <Link
            to={p}
            key={p}
            onClick={(e) =>
              e.currentTarget.closest("details")?.removeAttribute("open")
            }
          >
            {n}
          </Link>
        ))}
      </div>
    </details>
  );
}
