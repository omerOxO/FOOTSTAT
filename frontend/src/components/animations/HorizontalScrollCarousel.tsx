import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  motion,
  useScroll,
  useTransform,
  useReducedMotion,
} from "motion/react";
type Card = {
  id: string;
  title: string;
  url?: string;
  href: string;
  description?: string;
};
export function HorizontalScrollCarousel({
  cards,
  label,
}: {
  cards: Card[];
  label: string;
}) {
  const root = useRef<HTMLElement>(null),
    track = useRef<HTMLDivElement>(null),
    [end, measure] = useState(0),
    [compact, setCompact] = useState(true),
    reduce = useReducedMotion(),
    [focused, setFocus] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width:767px), (hover:none)");
    const update = () => setCompact(mq.matches);
    update();
    mq.addEventListener("change", update);
    const r = root.current,
      t = track.current;
    if (!r || !t) return;
    const o = new ResizeObserver(() =>
      measure(Math.max(0, t.scrollWidth - r.clientWidth)),
    );
    o.observe(r);
    o.observe(t);
    return () => {
      mq.removeEventListener("change", update);
      o.disconnect();
    };
  }, [cards.length]);
  const { scrollYProgress } = useScroll({
      target: root,
      offset: ["start start", "end end"],
    }),
    x = useTransform(scrollYProgress, [0, 1], [0, -end]);
  const pinned = !reduce && !compact && end > 0 && !focused;
  return (
    <section
      ref={root}
      className={"featureCarousel " + (pinned ? "pinned" : "")}
      style={{
        height: pinned ? Math.min(360, 100 + cards.length * 32) + "vh" : "auto",
      }}
      aria-label={label}
      onFocusCapture={() => setFocus(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocus(false);
      }}
    >
      <div className="carouselStage">
        <h2>{label}</h2>
        <div className="carouselViewport">
          <motion.div
            ref={track}
            className="carouselTrack"
            style={{ x: pinned ? x : 0 }}
          >
            {cards.map((c) => (
              <Link to={c.href} key={c.id}>
                {c.url && <img src={c.url} alt="" loading="lazy" />}
                <small>{c.description}</small>
                <h3>{c.title}</h3>
              </Link>
            ))}
          </motion.div>
        </div>
      </div>
    </section>
  );
}
