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
  const query=useApi("news/"+encodeURIComponent(id || ""));
  if(!query.data)return <QueryState query={query}/>;
  const n=query.data;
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
    {n.related?.length>0&&<section><h2>Related coverage</h2>{n.related.map((item:any)=><p key={item.id}><Link to={"/news/"+encodeURIComponent(item.id)}>{item.headline}</Link></p>)}</section>}
    </article>
  ) : (
    <Empty>Article unavailable.</Empty>
  );
}
