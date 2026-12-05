import { useEffect, useRef, useState } from "react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  useVelocity,
} from "motion/react";
export function VelocityText({
  text,
  height = 320,
}: {
  text: string;
  height?: number;
}) {
  const root = useRef<HTMLElement>(null),
    line = useRef<HTMLParagraphElement>(null),
    [width, setWidth] = useState(0),
    reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: root,
    offset: ["start start", "end end"],
  });
  const x = useTransform(scrollYProgress, [0, 1], [0, -width]);
  const skewX = useSpring(
    useTransform(useVelocity(x), [-1800, 1800], [45, -45]),
    { mass: 3, stiffness: 400, damping: 50 },
  );
  useEffect(() => {
    const n = line.current,
      r = root.current;
    if (!n || !r) return;
    const o = new ResizeObserver(() =>
      setWidth(Math.max(0, n.scrollWidth - r.clientWidth)),
    );
    o.observe(r);
    o.observe(n);
    return () => o.disconnect();
  }, [text]);
  return (
    <section
      className="velocity"
      aria-label="Result spotlight"
      ref={root}
      style={{ height: reduce || !width ? "auto" : height + "vh" }}
    >
      <div>
        <motion.p ref={line} style={reduce ? {} : { x, skewX }}>
          {text}
        </motion.p>
      </div>
    </section>
  );
}
