import { useEffect, useId, useRef, useState, type ComponentType } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Link, useLocation } from "react-router-dom";
type MenuTab = { id: string; title: string; Component: ComponentType };
function links(items: [string, string][]) {
  return function MenuLinks() {
    return (
      <>
        {items.map(([label, path]) => (
          <Link role="menuitem" key={path} to={path}>
            {label}
          </Link>
        ))}
      </>
    );
  };
}
const TABS: MenuTab[] = [
  {
    id: "matches",
    title: "Matches",
    Component: links([
      ["Live matches", "/live"],
      ["Fixtures", "/fixtures"],
      ["Results", "/results"],
    ]),
  },
  {
    id: "directory",
    title: "Directory",
    Component: links([
      ["Competitions", "/competitions"],
      ["Teams", "/teams"],
      ["Players", "/players"],
    ]),
  },
  {
    id: "desk",
    title: "Intelligence",
    Component: links([
      ["Predictions", "/predictions"],
      ["Analytics", "/analytics"],
      ["News", "/news"],
      ["Transfers", "/transfers"],
    ]),
  },
];
export function ShiftingDropDown({ tabs = TABS }: { tabs?: MenuTab[] }) {
  const [at, set] = useState(-1),
    [dir, direction] = useState(1),
    [nub, move] = useState(0);
  const base = useId(),
    root = useRef<HTMLElement>(null),
    buttons = useRef<(HTMLButtonElement | null)[]>([]),
    skipFocus = useRef(false),
    escapeClosed = useRef(false);
  const reduce = useReducedMotion(),
    location = useLocation();
  useEffect(() => set(-1), [location.pathname]);
  useEffect(() => {
    if (at < 0) return;
    const measure = () => {
      const r = root.current?.getBoundingClientRect(),
        b = buttons.current[at]?.getBoundingClientRect();
      if (r && b) move(b.left - r.left + b.width / 2);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [at]);
  const showTab = (i: number) => {
    if (i !== at) {
      direction(i > at ? 1 : -1);
      set(i);
    }
  };
  const Active = tabs[at]?.Component;
  return (
    <nav
      ref={root}
      aria-label="Football sections"
      className="shiftNav"
      onPointerLeave={(e) => {
        if (
          e.pointerType === "mouse" &&
          !root.current?.matches(":focus-within")
        )
          set(-1);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) set(-1);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && at >= 0) {
          e.preventDefault();
          escapeClosed.current = true;
          skipFocus.current = true;
          buttons.current[at]?.focus();
          skipFocus.current = false;
          set(-1);
        }
      }}
    >
      {tabs.map((t, i) => (
        <button
          ref={(n) => {
            buttons.current[i] = n;
          }}
          key={t.id}
          id={base + t.id}
          aria-expanded={at === i}
          aria-haspopup="menu"
          aria-controls={at === i ? base + "panel" : undefined}
          onPointerEnter={(e) => {
            if (e.pointerType === "mouse" && !escapeClosed.current) showTab(i);
          }}
          onFocus={() => {
            if (!skipFocus.current) showTab(i);
          }}
          onPointerMove={(e) => {
            if (escapeClosed.current && (e.movementX || e.movementY)) {
              escapeClosed.current = false;
              showTab(i);
            }
          }}
          onClick={() => {
            escapeClosed.current = false;
            showTab(i);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              showTab(i);
              requestAnimationFrame(() =>
                root.current
                  ?.querySelector<HTMLElement>(
                    '[data-active-menu="' + i + '"] [role="menuitem"]',
                  )
                  ?.focus(),
              );
            }
          }}
        >
          {t.title}
        </button>
      ))}
      <AnimatePresence>
        {Active && (
          <motion.div
            key="panel"
            className="shiftPanel"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.15 }}
          >
            <span className="navBridge" />
            <motion.i
              className="navNub"
              animate={{ left: nub }}
              transition={{ duration: reduce ? 0 : 0.15 }}
            />
            <div
              role="menu"
              id={base + "panel"}
              aria-labelledby={base + tabs[at].id}
              onKeyDown={(e) => {
                const links = Array.from(e.currentTarget.querySelectorAll("a"));
                const i = links.indexOf(e.target as HTMLAnchorElement);
                if (["ArrowDown", "ArrowUp"].includes(e.key)) {
                  e.preventDefault();
                  links[
                    (i + (e.key === "ArrowDown" ? 1 : -1) + links.length) %
                      links.length
                  ].focus();
                }
              }}
            >
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div
                  key={at}
                  data-active-menu={at}
                  initial={{ x: reduce ? 0 : dir * 14, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: reduce ? 0 : 0.12 }}
                >
                  <Active />
                </motion.div>
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  );
}
