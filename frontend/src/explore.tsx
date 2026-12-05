import {mediaPath} from "./provider-image";
import {VelocityText} from "./components/animations/VelocityText";
import {HoverLink} from "./components/animations/HoverLink";
import {PlayerWatch} from "./live-features";
import { ProfileFixtures } from "./profile-fixtures";
import { useState } from "react";
import { Link, useParams, useLocation } from "react-router-dom";
import { Search, Filter } from "lucide-react";
import { useApi, href, short, regions, date } from "./services";
import {
  Header,
  Section,
  QueryState,
  LeagueMark,
  Crest,
  Save,
  Empty,
  MatchRows,
  Table,
} from "./ui";
import { PlayerCard } from "./home";
export function Directory() {
  const kind = useLocation().pathname.slice(1),
    q = useApi(kind),
    [filter, set] = useState(""),
    [limit, more] = useState(36);
  const marks=useApi("media-map");
  if (!q.data) return <QueryState query={q} />;
  const players = kind === "players",
    comps = kind === "competitions",
    nation = kind === "national";
  const rows = q.data.filter((x: any) =>
    String(x.name || x)
      .toLowerCase()
      .includes(filter.toLowerCase()),
  );
  return (
    <>
      <Header
        kicker="Football directory"
        title={
          players
            ? "Player profiles"
            : comps
              ? "Competitions"
              : nation
                ? "National teams"
                : "Club directory"
        }
      />
      <label className="filterbox">
        <Search size={17} />
        <input
          value={filter}
          onChange={(e) => set(e.target.value)}
          placeholder={"Filter " + kind}
        />
      </label>
      <div className={players ? "playergrid" : "entitygrid"}>
        {rows.slice(0, limit).map((x: any) =>
          players ? (
            <PlayerCard p={x} key={x.id} />
          ) : (
            <div className="entity" key={x}>
              {comps ? <HoverLink heading={x} subheading={regions[x]||"Competition"} href={"/competitions/"+encodeURIComponent(x)} imgSrc={mediaPath(marks.data?.[x])}/> : <Link to={href(nation ? "teams" : kind, x)}>
                {comps ? <LeagueMark name={x} /> : <Crest name={x} />}
                <div>
                  <h3>{short(x)}</h3>
                  <small>
                    {comps
                      ? regions[x] || "International competition"
                      : nation
                        ? "National team"
                        : "Club profile"}
                  </small>
                </div>
              </Link>}
              <Save kind={nation ? "teams" : kind} id={x} />
            </div>
          ),
        )}
      </div>
      {!rows.length && <Empty>No matching records.</Empty>}
      {rows.length > limit && (
        <button className="secondary" onClick={() => more(limit + 36)}>
          Show more
        </button>
      )}
    </>
  );
}
export function Fixtures() {
  const path = useLocation().pathname.slice(1),
    status =
      path === "results" ? "finished" : path === "live" ? "live" : "upcoming",
    [page, setPage] = useState(1),
    [league, setLeague] = useState(""),
    [day, setDay] = useState(""),
    [team, setTeam] = useState(""),
    [round, setRound] = useState("");
  const leagues = useApi("competitions"),
    teams = useApi("teams"),
    qs = new URLSearchParams({
      page: String(page),
      limit: "20",
      status,
      competition: league,
      date: day,
      team,
      round,
    }),
    q = useApi("matches?" + qs.toString());
  return (
    <>
      <Header
        kicker="Match centre"
        title={
          path === "results"
            ? "Match results"
            : path === "live"
              ? "Live matches"
              : "Upcoming fixtures"
        }
      />
      <div className="filters">
        <Filter size={16} />
        <select
          aria-label="Competition"
          value={league}
          onChange={(e) => {
            setLeague(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All competitions</option>
          {leagues.data?.map((x: string) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select
          aria-label="Team"
          value={team}
          onChange={(e) => {
            setTeam(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All teams</option>
          {teams.data?.map((x: string) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <input
          aria-label="Match date"
          type="date"
          value={day}
          onChange={(e) => {
            setDay(e.target.value);
            setPage(1);
          }}
        />
        <input
          aria-label="Matchday filter"
          placeholder="Matchday 9"
          value={round}
          onChange={(e) => {
            setRound(e.target.value);
            setPage(1);
          }}
        />
      </div>
      {!q.data ? (
        <QueryState query={q} />
      ) : (
        <>
          <MatchRows matches={q.data.items} />
          {path==="results"&&q.data.items.length>0&&<VelocityText height={140} text={q.data.items.slice(0,3).map((m:any)=>m.home+" "+m.hg+"–"+m.ag+" "+m.away).join("  ·  ")}/>}
          <div className="pager">
            <button disabled={page === 1} onClick={() => setPage(page - 1)}>
              Previous
            </button>
            <span>
              Page {page} of {Math.max(1, Math.ceil(q.data.total / 20))}
            </span>
            <button
              disabled={page * 20 >= q.data.total}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </div>
        </>
      )}
    </>
  );
}
export function Profile() {
  const id = useParams().id!,
    kind = useLocation().pathname.split("/")[1],
    club = kind === "teams",
    [side, setSide] = useState("overall"),
    [year, setYear] = useState(""),
    [tab, setTab] = useState("Overview");
  const q = useApi(
    kind +
      "/" +
      encodeURIComponent(id) +
      "?" +
      new URLSearchParams({ side, season: year }),
  );
  if (!q.data) return <QueryState query={q} />;
  const d = q.data;
  return (
    <>
      <Header
        kicker={club ? "Team profile" : "Competition dashboard"}
        title={short(id)}
      >
        <Save kind={kind} id={id} />
      </Header>
      <div className="profilebar">
        {club ? <Crest name={id} /> : <LeagueMark name={id} />}
        <strong>
          {club ? (
            <Link to={href("competitions", d.competition)}>
              {d.competition}
            </Link>
          ) : (
            regions[id] || "International"
          )}
        </strong>
        <select
          aria-label="Season"
          value={year || d.season}
          onChange={(e) => setYear(e.target.value)}
        >
          {d.seasons.map((x: string) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      <div className="tabs">
        {[
          "Overview",
          "Fixtures",
          "Results",
          club ? "Squad" : "Teams",
          ...(club ? ["Updates"] : ["Scorers","Stats"]),
        ].map((x) => (
          <button
            className={tab === x ? "on" : ""}
            onClick={() => setTab(x)}
            key={x}
          >
            {x}
          </button>
        ))}
      </div>
      {tab === "Overview" && (
        <>
          <div className="statgrid">
            {(club
              ? [
                  [
                    "Played",
                    d.standings.find((r: any) => r.team === d.name)?.p,
                  ],
                  [
                    "Goals scored",
                    d.standings.find((r: any) => r.team === d.name)?.gf,
                  ],
                  [
                    "Goals conceded",
                    d.standings.find((r: any) => r.team === d.name)?.ga,
                  ],
                ]
              : [
                  ["Teams", d.teams.length],
                  ["Matches played", d.played],
                  ["Goals scored", d.goals],
                ]
            ).map(([n, v]) => (
              <div className="stat" key={n}>
                <small>{n}</small>
                <strong>{v ?? "—"}</strong>
              </div>
            ))}
          </div>
          {d.provider?.venue?.name && (
            <p>
              {d.provider.venue.name} · {d.provider.team?.country} · Founded{" "}
              {d.provider.team?.founded}
            </p>
          )}
          {!club && (
            <>
              <Section title="Standings" />
              <div className="tabs slim">
                {["overall", "home", "away"].map((x) => (
                  <button
                    key={x}
                    className={x === side ? "on" : ""}
                    onClick={() => setSide(x)}
                  >
                    {x}
                  </button>
                ))}
              </div>
              {d.groups ? (
                Object.entries(d.groups).map(([g, rows]) => (
                  <section key={g}>
                    <h3>{g}</h3>
                    <Table rows={rows as any[]} />
                  </section>
                ))
              ) : (
                d.standings.length?<Table rows={d.standings} />:<Empty>Season standings unavailable from the current feed.</Empty>
              )}
            </>
          )}
          <Section title="Recent results" />
          <MatchRows matches={d.results.slice(0, 5)} />
        </>
      )}
      {(tab === "Fixtures" || tab === "Results") && (
        <ProfileFixtures
          key={tab + d.season}
          name={d.name}
          club={club}
          season={d.season}
          status={tab === "Results" ? "finished" : "upcoming"}
          teams={d.teams}
          rounds={d.rounds}
        />
      )}
      {tab==="Scorers"&&(d.scorers?.length?d.scorers.map((p:any)=><Link className="newscard" key={p.id} to={href("players",p.id)}>{p.name} · {p.stats["Total Goals"]} goals</Link>):<Empty>Scorer rankings unavailable for this season.</Empty>)}{tab==="Stats"&&<div className="panel">Completed matches {d.played} · Total goals {d.goals}</div>}{club&&tab==="Updates"&&<PlayerWatch teams={[d.name]}/>}
      {tab === "Teams" && (
        <div className="entitygrid">
          {d.teams.map((x: string) => (
            <Link key={x} className="entity teamlink" to={href("teams", x)}>
              <Crest name={x} />
              {short(x)}
            </Link>
          ))}
        </div>
      )}
      {tab === "Squad" &&
        (d.squad.length ? (
          <>
            {Array.from(
              new Set<string>(d.squad.map((p: any) => p.position || "Squad")),
            ).map((pos) => (
              <section key={pos}>
                <Section title={pos} />
                <div className="playergrid">
                  {d.squad
                    .filter((p: any) => (p.position || "Squad") === pos)
                    .map((p: any) => (
                      <PlayerCard key={p.id} p={p} />
                    ))}
                </div>
              </section>
            ))}
          </>
        ) : (
          <Empty>Squad data is unavailable for this team and season.</Empty>
        ))}
      {tab === "Updates" && <TeamUpdates id={id} />}
    </>
  );
}
function TeamUpdates({ id }: { id: string }) {
  const q = useApi("team-updates/" + encodeURIComponent(id));
  return q.data ? (
    <>
      {q.data.items?.length ? (
        q.data.items.map((n: any) => (
          <a className="newscard" href={"/news/"+encodeURIComponent(n.id)} key={n.id}>
            <small>
              {n.publisher} · {date(n.date)}
            </small>
            <h3>{n.headline}</h3>
          </a>
        ))
      ) : (
        <Empty>No sourced updates for this team.</Empty>
      )}
      {q.data.updates?.transfers?.map((t: any, i: number) => (
        <div className="newscard" key={"t" + i}>
          <small>
            {t.source} · {t.date}
          </small>
          <p>
            {t.player} · {t.from} to {t.to} · {t.type}
          </p>
        </div>
      ))}
      {q.data.updates?.injuries?.map((v: any, i: number) => (
        <div className="newscard" key={"i" + i}>
          <small>
            {v.source} · Fixture {date(v.fixtureDate)}
          </small>
          <p>
            {v.player} · {v.reason}
          </p>
        </div>
      ))}
      {q.data.socials?.map((s: any) => (
        <button className="secondary" key={s.url} onClick={()=>navigator.clipboard.writeText(s.url)}>{s.platform} · {new URL(s.url).hostname}{new URL(s.url).pathname} · Copy</button>
      ))}
    </>
  ) : (
    <QueryState query={q} />
  );
}
export function News() {
  const path = useLocation().pathname.slice(1),
    q = useApi(path),
    [filter, set] = useState("");
  if (!q.data) return <QueryState query={q} />;
  const items = q.data.filter((n: any) => !filter || n.category === filter);
  return (
    <>
      <Header
        kicker="Editorial desk"
        title={path === "news" ? "Newsroom" : "Transfer centre"}
      />
      <div className="filters">
        <select
          aria-label="News category"
          value={filter}
          onChange={(e) => set(e.target.value)}
        >
          <option value="">All categories</option>
          {Array.from(new Set<string>(q.data.map((n: any) => n.category))).map(
            (v) => (
              <option key={v}>{v}</option>
            ),
          )}
        </select>
      </div>
      {items.map((n: any) => (
        <a
          key={n.id}
          className="newscard"

          rel="noreferrer"
          href={"/news/"+encodeURIComponent(n.id)}
        >
          <small>
            {n.category} · {n.publisher} · {n.dateMeaning} {date(n.date, true)}
          </small>
          <h2>{n.headline}</h2>
          <p>{n.summary}</p>
          <span>
            {n.dateMeaning ? "View data provider" : "Read report"} ↗
          </span>
        </a>
      ))}
      {!items.length && <Empty>No sourced reports in this category.</Empty>}
    </>
  );
}
