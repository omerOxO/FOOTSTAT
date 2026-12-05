import { useState } from "react";
import { Link } from "react-router-dom";
import { useStore } from "./state";
import { api, href, useApi, date } from "./services";
import { Header, Section, Empty, Save } from "./ui";
export function Favourites() {
  const { favs } = useStore(),
    q = useApi("overview");
  const stories = q.data?.news.filter((n: any) =>
    favs.some((f) =>
      f.kind === "players"
        ? n.players?.includes(f.entityId)
        : f.kind === "teams" &&
          n.teams?.some((s: string) => f.entityId.includes(s)),
    ),
  );
  return (
    <>
      <Header kicker="Personal workspace" title="Favourites" />
      {!favs.length ? (
        <Empty>
          Star a competition, team, player or match to save it here.
        </Empty>
      ) : (
        favs.map((f) => <Saved key={f.kind + f.entityId} {...f} />)
      )}
      {!!stories?.length && (
        <>
          <Section title="Your news" />
          {stories.map((n: any) => (
            <a className="newscard" href={"/news/"+encodeURIComponent(n.id)} key={n.id}>
              <small>
                {n.publisher} · {date(n.date)}
              </small>
              <h3>{n.headline}</h3>
            </a>
          ))}
        </>
      )}
    </>
  );
}
function Saved({ kind, entityId }: { kind: string; entityId: string }) {
  const q = useApi(kind + "/" + encodeURIComponent(entityId)),
    d = q.data;
  return (
    <div className="entity">
      <Link to={href(kind, entityId)}>
        <small>{kind}</small>
        <strong>
          {d?.match
            ? d.match.home + " vs " + d.match.away
            : d?.name || entityId}
        </strong>
      </Link>
      <Save kind={kind} id={entityId} />
    </div>
  );
}
export function Settings() {
  const s = useStore(),
    [mode, setMode] = useState("login"),
    [message, msg] = useState(""),
    [busy, working] = useState(false),
    q = useApi("overview");
  return (
    <>
      <Header kicker="Personal workspace" title="Settings" />
      <div className="panel settings">
        <h2>Appearance</h2>
        <div className="tabs">
          {["dark", "light"].map((t) => (
            <button
              key={t}
              className={t === s.theme ? "on" : ""}
              onClick={() => s.setTheme(t)}
            >
              {t} mode
            </button>
          ))}
        </div>
        <h2>Account</h2>
        {s.user ? (
          <>
            <p>Signed in as {s.user.email}</p>
            <label>
              <input
                type="checkbox"
                checked={!!s.user.notifications}
                onChange={async (e) => {
                  try {
                    await api("preferences", "PUT", {
                      theme: s.theme,
                      notifications: e.target.checked,
                    });
                    await s.reload();
                  } catch (err) {
                    msg(String(err));
                  }
                }}
              />{" "}
              Enable notification preference
            </label>
            <button
              className="secondary"
              onClick={async () => {
                await api("auth/logout", "POST");
                await s.reload();
              }}
            >
              Sign out
            </button>
          </>
        ) : (
          <>
            <div className="tabs">
              {["login", "register"].map((v) => (
                <button
                  className={mode === v ? "on" : ""}
                  key={v}
                  onClick={() => {
                    setMode(v);
                    msg("");
                  }}
                >
                  {v === "login" ? "Sign in" : "Register"}
                </button>
              ))}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                working(true);
                try {
                  await api("auth/" + mode, "POST", Object.fromEntries(data));
                  await s.reload();
                  msg("");
                } catch (err) {
                  msg((err as Error).message);
                } finally {
                  working(false);
                }
              }}
            >
              <label>
                Email
                <input
                  type="email"
                  required
                  name="email"
                  autoComplete="email"
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  name="password"
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                />
              </label>
              <button disabled={busy} className="button">
                {busy
                  ? "Please wait…"
                  : mode === "login"
                    ? "Sign in"
                    : "Create account"}
              </button>
            </form>
          </>
        )}
        {message && <p role="alert">{message}</p>}
        <h2>Data source</h2>
        <p>
          {q.data?.meta.source} ·{" "}
          {q.data?.meta.mode === "archive"
            ? "Historical replay as of " + q.data.meta.date
            : "Connected provider"}
        </p>
        <small>
          Last successful retrieval ·{" "}
          {q.data?.meta.syncedAt
            ? new Date(q.data.meta.syncedAt).toLocaleString()
            : "Awaiting synchronisation"}
        </small>
      </div>
    </>
  );
}
