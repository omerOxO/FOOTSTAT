import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
const Tech = lazy(() => import("./TechText")),
  Crystal = lazy(() => import("./CrystalizedBall")),
  Holo = lazy(() => import("./HoloCard")),
  Glow = lazy(() => import("./GlowCursor"));
type Settings = {
  fine: boolean;
  mobile: boolean;
  width: number;
  color: string;
  theme: "light" | "dark";
};
function Stage({
  className,
  children,
  desktop = false,
  fallback = null,
}: {
  className: string;
  children: (s: Settings) => ReactNode;
  desktop?: boolean;
  fallback?: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null),
    [settings, set] = useState<Settings | null>(null);
  useEffect(() => {
    const node = root.current;
    if (!node) return;
    let visible = false;
    const reduce = matchMedia("(prefers-reduced-motion:reduce)"),
      fine = matchMedia("(hover:hover) and (pointer:fine)");
    const update = () => {
      if (
        !visible ||
        document.hidden ||
        reduce.matches ||
        (desktop && !fine.matches)
      ) {
        set(null);
        return;
      }
      set({
        fine: fine.matches,
        mobile: !fine.matches || innerWidth < 768,
        width: node.clientWidth,
        color: getComputedStyle(node).getPropertyValue("--accent").trim(),
        theme:
          document.documentElement.dataset.theme === "light" ? "light" : "dark",
      });
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      update();
    });
    io.observe(node);
    const ro = new ResizeObserver(update);
    ro.observe(node);
    const mo = new MutationObserver(update);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    for (const q of [reduce, fine]) q.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      io.disconnect();
      ro.disconnect();
      mo.disconnect();
      for (const q of [reduce, fine]) q.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [desktop]);
  return (
    <div ref={root} className={className}>
      {fallback}
      {settings && <Suspense fallback={null}>{children(settings)}</Suspense>}
    </div>
  );
}
export function DeskTitle() {
  const title = "THE MATCH DESK.";
  return (
    <Stage className="deskTitle" fallback={<h1>{title}</h1>}>
      {(s) => (
        <Tech
          text={title}
          fontFamily="Barlow Condensed"
          fontSize={Math.max(60, Math.min(150, s.width / 8))}
          fontWeight={600}
          reveal="letter"
          dashLength={4}
          dashGap={2}
          specks={15}
          intro="none"
          introDuration={2}
          clickKick
          guides={false}
          letterSpacing={-0.05}
          color="currentColor"
          accentColor={s.color}
          reach={200}
          softness={0.7}
          lineStyle="dashed"
          strokeWidth={1.5}
          speed={1}
          bounce={0.4}
          selection
          labels
          draggable
          sweep
          align="center"
        />
      )}
    </Stage>
  );
}
export function ForecastCrystal() {
  return (
    <Stage className="forecastCrystal">
      {(s) => (
        <Crystal
          preset="plasma"
          color={s.color}
          theme={s.theme}
          size={0.7}
          crackle={0.85}
          fill={0.5}
          interactive={s.fine}
          hoverStrength={0.7}
          strands={6}
          flares={0.65}
          glow={0.9}
          sparks={0.6}
          particleCount={s.mobile ? 5000 : 15000}
          motion="rise"
          particleShape="square"
          depth={0.6}
          sway={0.5}
          twinkle={0.5}
          haze={0.7}
          dustSpeed={1}
          speed={1}
          intro
          paused={false}
        />
      )}
    </Stage>
  );
}
export function ProfileFoil({
  src,
  name,
  fallback,
}: {
  src: string;
  name: string;
  fallback: ReactNode;
}) {
  return (
    <Stage className="profileFoil" desktop fallback={fallback}>
      {() => (
        <Holo
          image={src}
          alt={name}
          preset="bursts"
          foilColor="#e2e6ec"
          intensity={0.85}
          scale={1}
          edgeSparkle={0.8}
          frame={4}
          glare={0.5}
          tiltMax={14}
          hoverScale={1.04}
          radius={14}
          width={320}
          idle
          shadow
        />
      )}
    </Stage>
  );
}
export function NewsGlow() {
  return (
    <Stage className="newsGlow" desktop>
      {(s) => (
        <Glow
          color={s.color}
          theme={s.theme}
          intensity={1.3}
          trailWidth={3}
          linger={1.4}
          glow={1.2}
          clickBurst
        />
      )}
    </Stage>
  );
}
