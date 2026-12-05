import {DeskTitle} from "./components/animations/FootballEffects";
import {SpotlightButton} from "./components/animations/SpotlightButton";
import {ClipPathLinks} from "./components/animations/ClipPathLinks";
import {ScoreTicker,HeadlineCarousel} from "./score-feeds";
import {PlayerWatch} from "./live-features";
import {ProviderImage} from "./provider-image";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, time, date } from "./services";
import { Hover } from "./animation/motion";
import { Link } from "react-router-dom";
import { Empty, QueryState } from "./ui";
export default function LiveDesk() {
  const q = useQuery({
      queryKey: ["scoreboard"],
      queryFn: () => api("scoreboard"),
      refetchInterval: 30000,
    }),
    [league, set] = useState(""),
    [selectedDay,setDay]=useState("");
  const feeds = q.data || [],
    games = feeds
      .filter((f: any) => !league || league === f.league)
      .flatMap((f: any) =>
        f.matches.map((m: any) => ({ ...m, updated: f.updated })),
      )
      .filter((m:any)=>!selectedDay || new Date(m.date).toLocaleDateString("en-CA")===selectedDay)
      .sort((a: any, b: any) => a.date.localeCompare(b.date));
  const featured =
    games.find((m: any) => m.status === "in") ||
    games.find((m: any) => m.status === "pre") ||
    games.at(-1);
  if(!q.data) return <QueryState query={q}/>;
  return (
    <>
      <div className="deskhead">
        <div className="eyebrow">FOOTSTAT / MATCH INTELLIGENCE</div>
        <DeskTitle/>
      </div>

      <section className="hero foothero">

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

      </section>
      {featured&&<SpotlightButton href={"/matches/"+(featured.internalId||"espn-"+featured.id)}>View match</SpotlightButton>}
      <ClipPathLinks items={feeds.map((f:any)=>{const name=f.matches[0]?.league||f.league;return {label:name,href:"/competitions/"+encodeURIComponent(name),icon:<ProviderImage name={name} src={f.matches[0]?.leagueLogo}/>}})}/>
      <div className="section-title" data-reveal>
        <h2>Scoreboard</h2>
        <Link to="/fixtures">Fixtures</Link>
      </div>
      <label>Match date <input type="date" value={selectedDay} onChange={e=>setDay(e.target.value)}/></label>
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
        <Empty>No fixtures available for this selection.</Empty>
      ) : (
        <div className="scoregrid">
          {games.map((m: any) => (
            <Hover key={m.id}>
              <Link
                className="scoretile"
                to={"/matches/"+encodeURIComponent(m.internalId||"espn-"+m.id)}


              >
                <small>
                  {date(m.date)} · {m.detail}
                </small>
                {[m.home, m.away].map((s) => (
                  <strong key={s.name}>
                    <ProviderImage name={s.name} src={s.crest}/>
                    {s.name}
                    <b>{s.score}</b>
                  </strong>
                ))}
                <small>
                  {m.source||"ESPN"} ·{" "}
                  {Date.now() - Date.parse(m.updated) > 180000
                    ? "Delayed · "
                    : ""}
                  Updated {time(m.updated)}
                </small>
              </Link>
            </Hover>
          ))}
        </div>
      )}
      <ScoreTicker matches={games}/>
      <HeadlineCarousel/>
      <PlayerWatch/>
    </>
  );
}
