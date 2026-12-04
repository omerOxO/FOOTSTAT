import { useState } from "react";
import { useApi } from "./services";
import { MatchRows, QueryState } from "./ui";
export function ProfileFixtures({
  name,
  club,
  season,
  status,
  teams,
  rounds,
}: {
  name: string;
  club: boolean;
  season: string;
  status: string;
  teams: string[];
  rounds: string[];
}) {
  const [page, setPage] = useState(1),
    [round, setRound] = useState(""),
    [day, setDay] = useState(""),
    [team, setTeam] = useState("");
  const query = new URLSearchParams({
      season,
      status,
      round,
      date: day,
      team: club ? name : team,
      competition: club ? "" : name,
      page: String(page),
      limit: "20",
    }),
    q = useApi("matches?" + query);
  return (
    <>
      <div className="filters">
        <select
          aria-label="Matchday"
          value={round}
          onChange={(e) => {
            setRound(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All matchdays</option>
          {rounds.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        {!club && (
          <select
            aria-label="Team"
            value={team}
            onChange={(e) => {
              setTeam(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All teams</option>
            {teams.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        )}
        <input
          aria-label="Match date"
          type="date"
          value={day}
          onChange={(e) => {
            setDay(e.target.value);
            setPage(1);
          }}
        />
      </div>
      {q.data ? (
        <>
          <MatchRows matches={q.data.items} />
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
      ) : (
        <QueryState query={q} />
      )}
    </>
  );
}
