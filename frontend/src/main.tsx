import {PlayerNews} from "./live-features";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/barlow-condensed/latin-700.css";
import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  useLocation,
} from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {Article,Entry} from "./internal-pages";
import LiveDesk from "./live-desk";
import Layout from "./layout";
import Home from "./home";
import { Store } from "./state";
import { Directory, Fixtures, Profile, News } from "./explore";
import { Favourites, Settings } from "./personal";
import "./style.css";
import "./components/animations/football-effects.css";
const load = (key: "Predictions" | "Match" | "Analytics" | "Player") =>
  lazy(() => import("./intelligence").then((m) => ({ default: m[key] })));
const Predictions = load("Predictions"),
  Match = load("Match"),
  Analytics = load("Analytics"),
  Player = load("Player");
function App() {
  const loc = useLocation();
  return (
    <Suspense fallback={<div className="skeleton" />}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Entry live={<LiveDesk/>} replay={<Home/>}/>} /><Route path="archive" element={<Entry live={<LiveDesk/>} replay={<Home/>}/>}/><Route path="news/:id" element={<Article/>}/>
          {["competitions", "teams", "national", "players"].map((p) => (
            <Route key={p} path={p} element={<Directory key={p} />} />
          ))}
          {["competitions", "teams"].map((p) => (
            <Route
              key={p}
              path={p + "/:id"}
              element={<Profile key={loc.pathname} />}
            />
          ))}
          {["results", "live", "fixtures"].map((p) => (
            <Route key={p} path={p} element={<Fixtures key={p} />} />
          ))}
          <Route path="players/:id/news" element={<PlayerNews/>}/><Route path="players/:id" element={<Player />} />
          <Route path="matches/:id" element={<Match key={loc.pathname} />} />
          <Route path="predictions" element={<Predictions />} />
          <Route path="analytics" element={<Analytics />} />
          {["news", "transfers"].map((p) => (
            <Route key={p} path={p} element={<News key={p} />} />
          ))}
          <Route path="favourites" element={<Favourites />} />
          <Route path="settings" element={<Settings />} />
          <Route
            path="*"
            element={
              <p>
                Page unavailable. <Link to="/">Return to overview</Link>
              </p>
            }
          />
        </Route>
      </Routes>
    </Suspense>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={new QueryClient()}>
    <BrowserRouter>
      <Store>
        <App />
      </Store>
    </BrowserRouter>
  </QueryClientProvider>,
);
