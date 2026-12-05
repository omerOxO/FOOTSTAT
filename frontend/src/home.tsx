import {ProviderImage} from "./provider-image";
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  CalendarDays,
  ChevronRight,
  Radio,
  ScanLine,
  Trophy,
} from "lucide-react";
import { motion } from "motion/react";
import {
  useApi,
  href,
  short,
  date,
  time,
  regions,
  type Game,
} from "./services";
import {
  Header,
  Section,
  MatchRows,
  Table,
  Meta,
  LeagueMark,
  QueryState,
  Button,
  Empty,
  Crest,
  Save,
} from "./ui";
export function PlayerCard({ p, portrait }: { p: any; portrait?: React.ReactNode }) {
  return (
    <Link to={href("players", p.id)} className="playercard">
      {portrait ?? <ProviderImage name={p.name} src={p.photo}/>}
      <div className="cardedges" />
      <div className="cardtop">
        <span>FS</span>
        {p.shirt != null && <span>#{p.shirt}</span>}
      </div>
      <div className="cardname">
        <small>
          {p.country} · {p.position}
        </small>
        <h2>{p.name}</h2>
        <span>{short(p.club || "")}</span>
        {p.stats && (
          <div className="trading-stats">
            {["appearances", "goals", "assists"]
              .filter((k) => p.stats[k] != null)
              .map((k) => (
                <span key={k}>
                  <b>{p.stats[k]}</b>
                  {k === "appearances" ? "Apps" : k}
                </span>
              ))}
          </div>
        )}
      </div>
    </Link>
  );
}
function Matchday({ m }: { m: Game }) {
  return (
    <div className="daycard">
      <div className="daycardtop">
        <span>{m.competition}</span>
        <Save kind="matches" id={m.id} />
      </div>
      <Link to={href("matches", m.id)}>
        <strong>
          <Crest name={m.home} logo={m.homeLogo} />
          {short(m.home)}
          <b>{m.hg ?? ""}</b>
        </strong>
        <strong>
          <Crest name={m.away} logo={m.awayLogo} />
          {short(m.away)}
          <b>{m.ag ?? ""}</b>
        </strong>
        <div className="kick">
          {m.status === "finished" ? "Full time" : time(m.date)}
          <span>{m.round}</span>
        </div>
      </Link>
    </div>
  );
}
export default function Home() {
  const q = useApi("overview"),
    [tab, setTab] = useState("Matchday");
  if (!q.data) return <QueryState query={q} />;
  const { hero: m, meta, competitions, players, news } = q.data,
    day: Game[] =
      q.data[
        tab === "Matchday" ? "matchday" : tab === "Results" ? "results" : "live"
      ];
  return (
    <>
      <Header title="Matchday overview" kicker="Intelligence desk">
        <span className="date-pill">
          <CalendarDays size={15} />
          {date(meta.date, true)}
        </span>
      </Header>
      {m && (
        <motion.section
          className="hero"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          <img
            src="/media/pitch.jpg"
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = "/media/stadium.jpg";
            }}
            alt=""
            className="heroimg"
          />
          <div className="heroshade" />
          <div className="herocontent">
            <div className="herotag">
              <i /> FEATURED MATCH
            </div>
            <div className="herocomp">
              <Trophy size={14} />
              {m.competition} <b> / </b> {m.round}
            </div>
            <h2>
              {short(m.home)} <em>vs</em>
              <br />
              {short(m.away)}
            </h2>
            <Meta m={m} />
            <Button asChild>
              <Link to={href("matches", m.id)}>
                <ScanLine size={16} /> Match centre
              </Link>
            </Button>
          </div>
          <div className="herocorner">
            <span className="ticks">▂ ▃ ▅ ▇</span> MATCH INTELLIGENCE
          </div>
        </motion.section>
      )}
      <div className="section-title">
        <h2>Match centre</h2>
        <Link to="/fixtures">
          All fixtures <ChevronRight size={14} />
        </Link>
      </div>
      <div className="tabs slim">
        {["Matchday", "Results", "Live"].map((x) => (
          <button
            key={x}
            className={x === tab ? "on" : ""}
            onClick={() => setTab(x)}
          >
            {x === "Live" && <Radio size={14} />} {x}
          </button>
        ))}
      </div>
      {day.length ? (
        <div className="daygrid">
          {day.slice(0, 4).map((m) => (
            <Matchday key={m.id} m={m} />
          ))}
        </div>
      ) : (
        <Empty>No live matches in this feed.</Empty>
      )}
      <Section title="Explore competitions" to="/competitions" />
      <div className="leagues">
        {competitions.map((s: string) => (
          <Link key={s} to={href("competitions", s)}>
            <LeagueMark name={s} />
            <strong>{s}</strong>
            <small>{regions[s] || "Competition"}</small>
          </Link>
        ))}
      </div>
      <div className="twocol">
        <section>
          <Section
            title="League standings"
            to={href("competitions", m?.competition || "Premier League")}
          />
          <div className="panel">
            <div className="panelhead">
              <Trophy size={16} />
              {m?.competition} <small>{meta.season}</small>
            </div>
            <Table rows={q.data.table} compact />
          </div>
        </section>
        <section>
          <Section title="Player spotlight" to="/players" />
          {players[0] ? (
            <PlayerCard p={players[0]} />
          ) : (
            <Empty>No player profiles in this feed.</Empty>
          )}
        </section>
      </div>
      <div className="twocol">
        <section>
          <Section title="Latest results" to="/results" />
          <MatchRows matches={q.data.results.slice(0, 4)} />
        </section>
        <section>
          <Section title="Newsroom" to="/news" />
          {news.slice(0, 3).map((n: any) => (
            <a
              className="newscard"
              href={"/news/"+encodeURIComponent(n.id)}
              key={n.id}

              rel="noreferrer"
            >
              <small>
                {n.publisher} · {date(n.date)}
              </small>
              <h3>{n.headline}</h3>
            </a>
          ))}
        </section>
      </div>
    </>
  );
}
