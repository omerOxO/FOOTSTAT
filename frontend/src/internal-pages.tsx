import type { ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { useApi, date } from "./services";
import { Empty, Header, QueryState } from "./ui";
export function Entry({
  live,
  replay,
}: {
  live: ReactNode;
  replay: ReactNode;
}) {
  const q = useApi("overview");
  return q.data ? (
    <>{q.data.meta.mode === "archive" ? replay : live}</>
  ) : (
    <QueryState query={q} />
  );
}
export function Article() {
  const { id } = useParams();
  const q = useApi("news"),
    t = useApi("transfers");
  const n = [...(q.data || []), ...(t.data || [])].find((v) => v.id === id);
  if (!n && (!q.data || !t.data)) return <QueryState query={!q.data ? q : t} />;
  return n ? (
    <article className="panel">
      <Header kicker={n.category} title={n.headline} />
      <small>
        {n.publisher} · {date(n.date, true)} · {n.status || "Reported"}
      </small>
      <p>{n.summary}</p>
      {n.matchId && (
        <Link to={"/matches/" + encodeURIComponent(n.matchId)}>
          Match centre
        </Link>
      )}
      {n.teams?.map((t: string) => (
        <p key={t}>
          <Link to={"/teams/" + encodeURIComponent(t)}>{t}</Link>
        </p>
      ))}
    </article>
  ) : (
    <Empty>Article unavailable.</Empty>
  );
}
