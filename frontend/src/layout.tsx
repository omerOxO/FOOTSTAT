import {ShiftingDropDown} from "./components/animations/ShiftingDropDown";
import {NewsGlow} from "./components/animations/FootballEffects";
import {PageMotion} from "./animation/motion";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import {
  NavLink,
  Link,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  Activity,
  ArrowLeftRight,
  Bookmark,
  CalendarDays,
  ChartNoAxesColumn,
  Flag,
  Globe2,
  House,
  Menu,
  Moon,
  Newspaper,
  Radio,
  Search,
  Settings2,
  Shield,
  Sun,
  Trophy,
  UserRound,
  UsersRound,
  Zap,
} from "lucide-react";
import { useApi, href } from "./services";
import { useStore } from "./state";
const groups = [
  {
    title: "Workspace",
    items: [
      ["Overview", "/", House],
      ["Competitions", "/competitions", Trophy],
      ["Clubs", "/teams", Shield],
      ["Players", "/players", UsersRound],
      ["National teams", "/national", Flag],
    ],
  },
  {
    title: "Match centre",
    items: [
      ["Live matches", "/live", Radio],
      ["Fixtures", "/fixtures", CalendarDays],
      ["Results", "/results", Activity],
    ],
  },
  {
    title: "Intelligence",
    items: [
      ["AI predictions", "/predictions", Zap],
      ["Analytics", "/analytics", ChartNoAxesColumn],
      ["Newsroom", "/news", Newspaper],
      ["Transfers", "/transfers", ArrowLeftRight],
    ],
  },
  {
    title: "Personal",
    items: [
      ["Favourites", "/favourites", Bookmark],
      ["Settings", "/settings", Settings2],
    ],
  },
] as const;
export default function Layout() {
  const [open, setOpen] = useState(false),
    [search, setSearch] = useState(""),
    [focused, setFocused] = useState(false),
    input = useRef<HTMLInputElement>(null),
    location = useLocation(),
    nav = useNavigate(),
    store = useStore(),
    overview = useApi("overview");
  const [deb, setDeb] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDeb(search), 160);
    return () => clearTimeout(t);
  }, [search]);
  const results = useApi("search?q=" + encodeURIComponent(deb));
  const client = useQueryClient();
  useEffect(() => {
    if (overview.data?.meta.mode !== "provider") return;
    const stream = new EventSource("/api/stream");
    stream.onmessage = () => {
      void client.invalidateQueries({
        predicate: (q) =>
          /^(overview|scoreboard|matches|fixtures|results|competitions|teams|players|player-watch|news|predictions)/.test(
            String(q.queryKey[0]),
          ),
      });
    };
    return () => stream.close();
  }, [overview.data?.meta.mode, client]);
  useEffect(() => {
    setOpen(false);
    setFocused(false);
    setSearch("");
    window.scrollTo(0, 0);
  }, [location.pathname]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        input.current?.focus();
      }
      if (e.key === "Escape") {
        setOpen(false);
        setFocused(false);
        input.current?.blur();
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
  return (
    <div className="app">
      {open && (
        <button
          className="veil"
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
        />
      )}
      <aside id="football-navigation" className={open ? "open" : ""}>
        <Link className="brand" to="/">
          <span className="brandmark">
            <i />
            <i />
            <i />
          </span>
          FOOT<span>STAT</span>
        </Link>
        <nav>
          {groups.map((g) => (
            <div className="navgroup" key={g.title}>
              <small>{g.title}</small>
              {g.items.map(([label, path, Icon]) => (
                <NavLink end={path === "/"} key={path} to={path}>
                  <Icon size={17} />
                  {label}
                  {path === "/live" && !!overview.data?.live.length && (
                    <i className="dot" />
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidefoot">
          <Globe2 size={16} /> Football Intelligence
        </div>
      </aside>
      <div className="main">
        {location.pathname==="/news"&&<NewsGlow/>}<header><ShiftingDropDown/>
          <button
            className="icon mobile"
            aria-label="Open navigation" aria-expanded={open} aria-controls="football-navigation"
            onClick={() => setOpen(true)}
          >
            <Menu />
          </button>
          <div className="searchbox">
            <Search size={17} />
            <input
              aria-label="Global search"
              ref={input}
              placeholder="Search teams, players, competitions..."
              value={search}
              onFocus={() => setFocused(true)}
              onBlur={() => setTimeout(() => setFocused(false), 150)}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && results.data?.[0])
                  nav(href(results.data[0].kind, results.data[0].id));
              }}
            />
            <kbd>Ctrl K</kbd>
            {focused && search && (
              <div className="searchresults">
                {results.data?.length ? (
                  results.data.map((x: any) => (
                    <Link key={x.kind + x.id} to={href(x.kind, x.id)}>
                      {x.name}
                      <small>{x.kind}</small>
                    </Link>
                  ))
                ) : (
                  <p>No matching results</p>
                )}
              </div>
            )}
          </div>
          <div className="top-actions">
            <span className="mode">
              <i />
              {overview.data?.meta.mode === "provider"
                ? "LIVE · "+overview.data.meta.source+(overview.data.meta.syncedAt?" · "+new Date(overview.data.meta.syncedAt).toLocaleTimeString():" · Awaiting sync")
                : overview.data?.meta.mode==="archive"?"REPLAY DATA":"Connecting"}
            </span>
            <button
              className="icon"
              aria-label="Switch colour theme"
              onClick={() =>
                store.setTheme(store.theme === "dark" ? "light" : "dark")
              }
            >
              {store.theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <Link
              className="avatar"
              aria-label="Account settings"
              to="/settings"
            >
              {store.user ? (
                store.user.email[0].toUpperCase()
              ) : (
                <UserRound size={17} />
              )}
            </Link>
          </div>
        </header>
        <main>
          {overview.data?.meta.stale && (
            <div className="notice">
              {overview.data.meta.syncedAt
                ? "Provider feed delayed · Last successful sync " +
                  new Date(overview.data.meta.syncedAt).toLocaleString()
                : "Waiting for the first successful provider sync."}
            </div>
          )}
          <PageMotion key={location.pathname}><Outlet /></PageMotion>
        </main>
        <footer>
          FOOTSTAT{" "}
          <span>
            Data · {overview.data?.meta.source || "Connecting"} &nbsp; /
            &nbsp; {overview.data?.meta.mode==="archive"&&<a href="/media/credits.html">Media credits</a>}
          </span>
        </footer>
      </div>
      {store.notify && (
        <div role="status" className="toast">
          {store.notify}
        </div>
      )}
    </div>
  );
}
