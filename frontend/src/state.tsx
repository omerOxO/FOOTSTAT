import {
  createContext,
  useContext,
  useState,
  useEffect,
  type ReactNode,
} from "react";
import { api, useApi } from "./services";
import { useQueryClient } from "@tanstack/react-query";
type Fav = { kind: string; entityId: string };
type State = {
  favs: Fav[];
  toggle: (kind: string, id: string) => Promise<void>;
  theme: string;
  setTheme: (s: string) => void;
  user: any;
  reload: () => Promise<void>;
  notify: string;
  setNotify: (s: string) => void;
};
const C = createContext<State>(null!);
function read<T>(k: string, d: T): T {
  try {
    return JSON.parse(localStorage.getItem(k) || "null") ?? d;
  } catch {
    return d;
  }
}
export function Store({ children }: { children: ReactNode }) {
  const client = useQueryClient(),
    me = useApi("auth/me");
  const [guest, setGuest] = useState<Fav[]>(() => read("fiq-favs", [])),
    [account, setAccount] = useState<Fav[]>([]),
    [theme, applyTheme] = useState(() => read("fiq-theme", "dark")),
    [notify, setNotify] = useState("");
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("fiq-theme", JSON.stringify(theme));
  }, [theme]);
  useEffect(() => {
    let active = true;
    if (me.data) {
      applyTheme(me.data.theme);
      api<Fav[]>("favourites")
        .then((f) => {
          if (active) setAccount(f);
        })
        .catch((e) => setNotify(e.message));
    }
    return () => {
      active = false;
    };
  }, [me.data]);
  const favs = me.data ? account : guest;
  async function toggle(kind: string, entityId: string) {
    const saved = !favs.some((f) => f.kind === kind && f.entityId === entityId),
      next = saved
        ? [...favs, { kind, entityId }]
        : favs.filter((f) => f.kind !== kind || f.entityId !== entityId);
    if (me.data) {
      try {
        await api("favourites", "PUT", { kind, entityId, saved });
        setAccount(next);
      } catch (e) {
        setNotify(String(e));
        return;
      }
    } else {
      setGuest(next);
      localStorage.setItem("fiq-favs", JSON.stringify(next));
    }
    setNotify(saved ? "Added to favourites" : "Removed from favourites");
  }
  function setTheme(t: string) {
    applyTheme(t);
    if (me.data)
      api("preferences", "PUT", {
        theme: t,
        notifications: !!me.data.notifications,
      }).catch((e) => setNotify(e.message));
  }
  useEffect(() => {
    if (notify) {
      const id = setTimeout(() => setNotify(""), 3000);
      return () => clearTimeout(id);
    }
  }, [notify]);
  return (
    <C.Provider
      value={{
        favs,
        toggle,
        theme,
        setTheme,
        user: me.data,
        reload: async () => {
          await client.invalidateQueries({ queryKey: ["auth/me"] });
        },
        notify,
        setNotify,
      }}
    >
      {children}
    </C.Provider>
  );
}
export const useStore = () => useContext(C);
