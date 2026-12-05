import { Link } from "react-router-dom";
import { useReducedMotion } from "motion/react";
import { useState } from "react";
import { date, href, useApi } from "./services";

export function ScoreTicker({ matches }: { matches: any[] }) {
  const reduce = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const watch = useApi<any[]>("player-watch");
  const items = [
    ...matches
      .filter(
        (m) => m.status === "in" && Date.now() - Date.parse(m.updated) < 180000,
      )
      .map((m) => ({
        label:
          m.home.name +
          " " +
          m.home.score +
          "–" +
          m.away.score +
          " " +
          m.away.name +
          " · " +
          m.detail,
        to: href("matches", m.internalId || "espn-" + m.id),
      })),
    ...(watch.data || [])
      .filter((p) => Date.now() - Date.parse(p.fetchedAt) < 300000)
      .slice(0, 5)
      .map((p) => ({
        label: p.name + " · " + p.availability.status,
        to: href("players", p.id),
      })),
  ];
  if (!items.length) return null;
  return (
    <section className="scoreticker" aria-label="Live scores and player watch">
      {!reduce && (
        <button
          type="button"
          onClick={() => setPaused((v) => !v)}
          aria-pressed={paused}
        >
          {paused ? "Resume" : "Pause"}
        </button>
      )}
      <div className="tickerwindow">
        <div className={paused || reduce ? "tickerstrip still" : "tickerstrip"}>
          {items.map((item) => (
            <Link key={item.to} to={item.to}>
              {item.label}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

export function HeadlineCarousel() {
  const news = useApi<any[]>("news");
  const articles = news.data?.slice(0, 8);
  if (!articles?.length) return null;
  return (
    <section aria-label="Headlines">
      <h2>Headlines</h2>
      <div className="headlinecarousel">
        {articles.map((a) => (
          <Link key={a.id} to={href("news", a.id)}>
            <small>
              {a.publisher} · {date(a.date, true)}
            </small>
            <h3>{a.headline}</h3>
            <span>{a.status}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
