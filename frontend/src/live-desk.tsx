import { lazy, Suspense, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, time, date } from "./services";
import { Hover } from "./animation/motion";
import { Link } from "react-router-dom";
import { Empty, QueryState } from "./ui";
const Orb = lazy(() =>
  import("./animation/orb").then((m) => ({ default: m.MatchOrb })),
);
export default function LiveDesk() {
  const q = useQuery({
      queryKey: ["scoreboard"],
      queryFn: () => api("scoreboard"),
      refetchInterval: 30000,
    }),
    [league, set] = useState("");
  const feeds = q.data || [],
    games = feeds
      .filter((f: any) => !league || league === f.league)
      .flatMap((f: any) =>
        f.matches.map((m: any) => ({ ...m, updated: f.updated })),
      )
      .sort((a: any, b: any) => a.date.localeCompare(b.date));
  const featured =
    games.find((m: any) => m.status === "in") ||
    games.find((m: any) => m.status === "pre") ||
    games.at(-1);
  return (
    <>
      <div className="deskhead">
        <div className="eyebrow">FOOTSTAT / MATCH INTELLIGENCE</div>
        <h1>
          THE MATCH DESK<span>.</span>
        </h1>
      </div>
      <section className="hero foothero">
        <img className="heroimg" src="/media/pitch.jpg" alt="" />
        <div className="heroshade" />
        <div className="herocontent">
          <div className="herotag">{featured?.league || "Scoreboard"}</div>
          <h2>
            {featured?.home.name || "Match desk"}
            <br />
            {featured && (
              <>
                <em>vs</em> {featured.away.name}
              </>
            )}
          </h2>
          {featured && (
            <p>
              {date(featured.date, true)} · {time(featured.date)} ·{" "}
              {featured.detail}
            </p>
          )}
        </div>
        <div className="herocorner">
          <Suspense>
            <Orb />
          </Suspense>
        </div>
      </section>
      <div className="section-title" data-reveal>
        <h2>Scoreboard</h2>
        <Link to="/archive">Historical replay</Link>
      </div>
      <div className="tabs">
        <button className={!league ? "on" : ""} onClick={() => set("")}>
          All leagues
        </button>
        {feeds.map((f: any) => (
          <button
            key={f.league}
            className={league === f.league ? "on" : ""}
            onClick={() => set(f.league)}
          >
            {f.matches[0]?.league || f.league}
          </button>
        ))}
      </div>
      {!q.data ? (
        <QueryState query={q} />
      ) : !games.length ? (
        <Empty>Awaiting current match data from ESPN.</Empty>
      ) : (
        <div className="scoregrid">
          {games.map((m: any) => (
            <Hover key={m.id}>
              <a
                className="scoretile"
                href={m.url}
                target="_blank"
                rel="noreferrer"
              >
                <small>
                  {date(m.date)} · {m.detail}
                </small>
                {[m.home, m.away].map((s) => (
                  <strong key={s.name}>
                    {s.crest && <img src={s.crest} alt="" loading="lazy" />}
                    {s.name}
                    <b>{s.score}</b>
                  </strong>
                ))}
                <small>
                  ESPN ·{" "}
                  {Date.now() - Date.parse(m.updated) > 180000
                    ? "Delayed · "
                    : ""}
                  Updated {time(m.updated)}
                </small>
              </a>
            </Hover>
          ))}
        </div>
      )}
    </>
  );
}
