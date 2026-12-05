import {ProviderImage,mediaPath} from "./provider-image";
import {ProfileFoil,ForecastCrystal} from "./components/animations/FootballEffects";
import {OutlineCards} from "./components/animations/OutlineCards";
import {SlideTabs} from "./components/animations/SlideTabs";
import {PlayerWatch} from "./live-features";
import { useState } from "react";
import { useParams, Link } from "react-router-dom";
import {
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { BrainCircuit } from "lucide-react";
import { date, href, short, useApi } from "./services";
import {
  Header,
  Section,
  Save,
  Meta,
  Empty,
  QueryState,
  MatchRows,
  Crest,
} from "./ui";
import { PlayerCard } from "./home";
export function Forecast({ id }: { id: string }) {
  const q = useApi("predictions/" + encodeURIComponent(id));
  if (!q.data) return <QueryState query={q} />;
  const p = q.data;
  if (!p.available)
    return (
      <Empty>
        {p.reason || "Insufficient eligible history for this fixture."}
      </Empty>
    );
  return (
    <div className="panel forecast">
      <small>Analytical estimate, not a guaranteed result.</small><div className="eyebrow">
        <BrainCircuit size={15} /> Model forecast
      </div>
      <div className="statgrid">
        {Object.entries(p.probabilities).map(([k, v]) => (
          <div className="stat" key={k}>
            <small>{k === "draw" ? "Draw" : k + " win"}</small>
            <strong>{String(v)}%</strong>
          </div>
        ))}
      </div>
      <div className="probbar">
        {Object.entries(p.probabilities).map(([k, v]) => (
          <i key={k} style={{ width: v + "%" }} />
        ))}
      </div>
      <p>
        Expected goals{" "}
        <b>
          {p.expectedGoals.home} – {p.expectedGoals.away}
        </b>
      </p>
      <p>
        Likely scorelines ·{" "}
        {p.scorelines
          .map((s: any) => s.score + " (" + s.probability + "%)")
          .join(" · ")}
      </p>
      <p>Model confidence · {p.confidence}% for its most likely outcome</p>
      <h3>What influenced the forecast</h3>
      <ul>
        {p.explanation.map((s: string) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
      <small>
        {p.modelVersion} · {p.history.home} home-team matches / {p.history.away}{" "}
        away-team matches · Data through {p.dataThrough} · Generated{" "}
        {date(p.generatedAt, true)}
      </small>
    </div>
  );
}
export function Match() {
  const id = useParams().id!,
    q = useApi("matches/" + id),
    [tab, set] = useState("Overview");
  if (!q.data) return <QueryState query={q} />;
  const { match: m, detail, h2h } = q.data;
  return (
    <>
      <Header kicker={m.competition} title="Match centre">
        <Save kind="matches" id={id} />
      </Header>
      <div className="scoreboard">
        <div className="eyebrow">
          {m.round} · {m.status} {m.minute != null ? m.minute + "′" : ""}
        </div>
        <div className="scoreteams">
          {[m.home, m.away].map((x) => (
            <Link to={href("teams", x)} key={x}>
              <Crest name={x} logo={x === m.home ? m.homeLogo : m.awayLogo} />
              <h2>{short(x)}</h2>
            </Link>
          ))}
          <strong>{m.hg == null ? "vs" : m.hg + " : " + m.ag}</strong>
        </div>
        <Meta m={m} />
        {m.venue && <small>{m.venue}</small>}
        {m.score?.p && <p>Penalties · {m.score.p.join(" – ")}</p>}
      </div>
      <SlideTabs label="Match detail" panelId="match-detail-panel" tabs={["Overview","Prediction","Timeline","Lineups","Statistics","Team news"]} value={tab} onChange={set}/>
      <section role="tabpanel" aria-label={tab} id="match-detail-panel">
      {tab === "Overview" && (
        <>
          <Section title="Head-to-head" />
          <MatchRows matches={h2h} />
          {q.data.news?.length > 0 && (
            <>
              <Section title="Related reports" />
              {q.data.news.map((n: any) => (
                <a className="newscard" key={n.id} href={"/news/"+encodeURIComponent(n.id)}>
                  <small>
                    {n.publisher} · {date(n.date, true)}
                  </small>
                  <h3>{n.headline}</h3>
                </a>
              ))}
            </>
          )}
        </>
      )}
      {tab==="Team news"&&<><PlayerWatch teams={[m.home,m.away]}/>{q.data.news?.map((n:any)=><Link className="newscard" key={n.id} to={href("news",n.id)}>{n.headline}</Link>)}</>}{tab === "Prediction" && <Forecast id={id} />}{" "}
      {tab === "Timeline" &&
        (detail?.events?.length ? (
          <div className="panel">
            {detail.events.map((e: any, i: number) => (
              <p key={i}>
                <b>{e.time?.elapsed ?? e.minute}′</b> · {e.type || "Goal"} ·{" "}
                {e.player?.name || e.name || ""} ·{" "}
                {e.team?.name || String(e.team || "")}
              </p>
            ))}
          </div>
        ) : (
          <Empty>No event feed for this match.</Empty>
        ))}
      {tab === "Lineups" &&
        (detail?.lineups?.length ? (
          detail.lineups.map((l: any) => (
            <div className="panel" key={l.team.id}>
              <h3>
                {l.team.name} · {l.formation}
              </h3>
              {["startXI", "substitutes"].map((k) => (
                <p key={k}>
                  <b>{k === "startXI" ? "Starting XI" : "Substitutes"}</b> ·{" "}
                  {l[k]?.map((p: any) => p.player.name).join(", ")}
                </p>
              ))}
            </div>
          ))
        ) : (
          <Empty>Lineups unavailable from this source.</Empty>
        ))}
      {tab === "Statistics" &&
        (detail?.statistics?.length ? (
          detail.statistics.map((s: any) => (
            <div className="panel" key={s.team.id}>
              <h3>{s.team.name}</h3>
              {s.statistics.map((v: any) => (
                <p key={v.type}>
                  {v.type} · {v.value ?? "Unavailable"}
                </p>
              ))}
            </div>
          ))
        ) : (
          <Empty>No detailed match statistics in this source.</Empty>
        ))}
      </section>
    </>
  );
}
export function Player() {
  const id = useParams().id!,
    q = useApi("players/" + encodeURIComponent(id)),
    [period, setPeriod] = useState(0);
  if (!q.data) return <QueryState query={q} />;
  const p = { ...q.data, ...q.data.periods?.[period] };
  return (
    <>
      <Header kicker="Player dossier" title={p.name}>
        <Save kind="players" id={id} />
      </Header>
      <div className="twocol playerprofile">
        <PlayerCard p={p} portrait={p.photo&&<ProfileFoil name={p.name} src={mediaPath(p.photo)} fallback={<ProviderImage name={p.name} src={p.photo}/>}/>} />
        <div className="panel">
          <h2>Player profile</h2>
          {[
            ["Club", p.club],
            ["Position", p.position],
            ["Nationality", p.country],
            ["Date of birth", p.born],
            [
              "Height",
              typeof p.height === "number" ? p.height + " cm" : p.height,
            ],
            ["Preferred foot", p.foot],
            ["Shirt number", p.shirt],
          ]
            .filter(([, v]) => v != null)
            .map(([n, v]) => (
              <p className="fact" key={n}>
                <span>{n}</span>
                <b>
                  {n === "Club" ? (
                    <Link to={href("teams", String(v))}>{v}</Link>
                  ) : (
                    String(v)
                  )}
                </b>
              </p>
            ))}
        </div>
      </div>
      <Section title={"Season statistics · " + p.season} />
      {p.periods?.length > 1 && (
        <select
          aria-label="Club and competition"
          value={period}
          onChange={(e) => setPeriod(Number(e.target.value))}
        >
          {p.periods.map((v: any, i: number) => (
            <option key={i} value={i}>
              {v.club} · {v.competition}
            </option>
          ))}
        </select>
      )}
      <div className="statgrid">
        {Object.entries(p.stats || {}).map(([k, v]) => (
          <div key={k} className="stat">
            <small>{k}</small>
            <strong>{String(v)}</strong>
          </div>
        ))}
      </div>
      <Link className="secondary" to={href("players",p.id)+"/news"}>News &amp; controversies</Link><Section title="Availability"/><div className="panel"><strong>{p.availability?.status||"Unknown"}</strong><p>{p.availability?.reason||"No current verified availability report."}</p>{p.availability?.source&&<small>{p.availability.source} · {p.availability.verification} · Updated {date(p.availability.fetchedAt,true)}</small>}{p.availability?.reportedReturn&&<p>Return date (reported estimate) · {date(p.availability.reportedReturn)}</p>}{p.availability?.fixtureDate&&<p>Affected fixture · {date(p.availability.fixtureDate,true)}</p>}</div>{p.statusHistory?.map((e:any,i:number)=><p key={i}>{e.source} · {e.verification} · {date(e.fetchedAt,true)} · {e.status} · {e.reason}</p>)}<Section title="Career history" />
      {p.career?.length ? (
        <div className="panel">
          {p.career.map((x: any, i: number) => (
            <p className="fact" key={i}>
              <strong>{typeof x === "string" ? x : x.club || x.team}</strong>
              <span>{x.period || x.years || x.season}</span>
            </p>
          ))}
        </div>
      ) : (
        <Empty>Career records unavailable.</Empty>
      )}
      {p.bio && <p>{p.bio}</p>}
      {!!p.news?.length && (
        <>
          <Section title="Related reports" />
          {p.news.map((n: any) => (
            <a className="newscard" href={"/news/"+encodeURIComponent(n.id)} key={n.id}>
              <small>
                {n.publisher} · {date(n.date, true)}
              </small>
              <h3>{n.headline}</h3>
            </a>
          ))}
        </>
      )}
      {p.source && (
        <p>
          <span>Source · {new URL(p.source).hostname}</span>
        </p>
      )}
    </>
  );
}
export function Predictions() {
  const q = useApi("overview");
  const [chosen, set] = useState("");
  if (!q.data) return <QueryState query={q} />;
  const matches = [q.data.hero, ...q.data.upcoming].filter(
    (m, i, arr) => m && arr.findIndex((v) => v?.id === m.id) === i,
  );
  const m = matches.find((x) => x.id === chosen) || matches[0];
  return (
    <>
      <div className="predictionHeading"><Header kicker="Football intelligence" title="AI predictions" /><ForecastCrystal/></div>
      {m ? (
        <>
          <label className="filters">
            Fixture{" "}
            <select value={m.id} onChange={(e) => set(e.target.value)}>
              {matches.map((x) => (
                <option key={x.id} value={x.id}>
                  {short(x.home)} vs {short(x.away)} · {date(x.date)}
                </option>
              ))}
            </select>
          </label>
          <Forecast id={m.id} />
          <OutlineCards items={matches.slice(0,3).map(x=>({label:x.home+" vs "+x.away,href:href("matches",x.id),image:x.homeLogo?mediaPath(x.homeLogo):undefined}))}/>
          <p>Analytical estimate, not a guaranteed result.</p>
          <p>
            <Link to={href("matches", m.id)}>Open match centre</Link>
          </p>
        </>
      ) : (
        <Empty>No upcoming fixtures available.</Empty>
      )}
    </>
  );
}
export function Analytics() {
  const leagues = useApi("competitions"),
    players = useApi("players"),
    [league, setLeague] = useState(""),
    [mode, setMode] = useState("League"),
    [first, setFirst] = useState(""),
    [second, setSecond] = useState("");
  const selected =
    league ||
    (leagues.data?.includes("Premier League")
      ? "Premier League"
      : leagues.data?.[0]) ||
    "Premier League";
  const q = useApi("analytics/" + encodeURIComponent(selected));
  if (!q.data) return <QueryState query={q} />;
  const d = q.data,
    ps = mode === "Players",
    options = ps ? (players.data || []).map((p: any) => p.name) : d.teams,
    a = options.includes(first) ? first : options[0],
    b =
      options.includes(second) && second !== a
        ? second
        : options.find((x: string) => x !== a);
  const get = (name: string) =>
    ps
      ? players.data?.find((p: any) => p.name === name)?.stats
      : d.standings.find((t: any) => t.team === name);
  const rows =
    mode === "League"
      ? [...d.standings]
          .sort((x, y) => y.gf - x.gf)
          .slice(0, 8)
          .map((r) => ({ name: short(r.team), Goals: r.gf }))
      : Object.keys(get(a) || {})
          .filter(
            (k) =>
              typeof get(a)[k] === "number" && typeof get(b)?.[k] === "number",
          )
          .map((k) => ({ name: k, [a]: get(a)[k], [b]: get(b)[k] }));
  return (
    <>
      <Header kicker="Intelligence desk" title="Performance analytics" />
      <div className="tabs">
        {["League", "Clubs", "Players"].map((v) => (
          <button
            className={mode === v ? "on" : ""}
            key={v}
            onClick={() => {
              setMode(v);
              setFirst("");
              setSecond("");
            }}
          >
            {v}
          </button>
        ))}
      </div>
      <div className="filters">
        {!ps && (
          <select
            aria-label="League"
            value={selected}
            onChange={(e) => setLeague(e.target.value)}
          >
            {leagues.data?.map((n: string) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        )}
        {mode !== "League" &&
          [a, b].map((v, i) => (
            <select
              aria-label={"Selection " + (i + 1)}
              key={i}
              value={v || ""}
              onChange={(e) => (i ? setSecond : setFirst)(e.target.value)}
            >
              {options
                .filter((x: string) => (i ? x !== a : true))
                .map((n: string) => (
                  <option key={n}>{n}</option>
                ))}
            </select>
          ))}
      </div>
      <div className="panel">
        <h2>
          {mode === "League"
            ? "Top attacking teams"
            : "Head-to-head comparison"}
        </h2>
        <small>
          {ps
            ? "Archived player season statistics"
            : selected + " · " + d.season + " · " + d.played + " matches"}
        </small>
        {rows.length ? (
          <div style={{ height: 330, marginTop: 24 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows} margin={{ bottom: 48 }}>
                <CartesianGrid stroke="#64738133" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 12, fill: "var(--muted)" }}
                  interval={0}
                  angle={-25}
                  textAnchor="end"
                />
                <YAxis tick={{ fill: "var(--muted)" }} />
                <Tooltip
                  contentStyle={{
                    background: "var(--panel)",
                    border: "1px solid var(--line)",
                  }}
                />
                {(mode === "League" ? ["Goals"] : [a, b]).map((k, i) => (
                  <Bar
                    key={k}
                    dataKey={k}
                    fill={i ? "#7ba5e3" : "#9dc84b"}
                    radius={[4, 4, 0, 0]}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <Empty>No comparable statistics available.</Empty>
        )}
      </div>
    </>
  );
}
