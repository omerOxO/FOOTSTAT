import {HorizontalScrollCarousel} from "./components/animations/HorizontalScrollCarousel";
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
  return <HorizontalScrollCarousel label="Headlines" cards={articles.map(a=>({id:a.id,title:a.headline,description:[a.publisher,date(a.date,true),a.status].filter(Boolean).join(" · "),href:href("news",a.id)}))}/>;
}
