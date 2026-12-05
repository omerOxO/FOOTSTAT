import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "motion/react";
import { Link } from "react-router-dom";
import { FiArrowUpRight } from "react-icons/fi";
export function HoverLink({
  heading,
  subheading,
  imgSrc,
  href,
}: {
  heading: string;
  subheading: string;
  imgSrc?: string;
  href: string;
}) {
  const x = useMotionValue(0.5),
    y = useMotionValue(0.5),
    reduce = useReducedMotion();
  const left = useTransform(useSpring(x), [0, 1], ["60%", "70%"]),
    top = useTransform(useSpring(y), [0, 1], ["40%", "60%"]);
  return (
    <Link
      className="hoverRow"
      to={href}
      onPointerMove={(e) => {
        if (reduce || e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        x.set((e.clientX - r.left) / r.width);
        y.set((e.clientY - r.top) / r.height);
      }}
    >
      <motion.div
        initial="rest"
        whileHover={reduce ? "rest" : "over"}
        whileFocus="over"
        animate="rest"
      >
        <span className="sr-only">{heading}</span>
        <motion.strong
          aria-hidden
          variants={{
            over: {
              transition: { staggerChildren: 0.075, delayChildren: 0.25 },
            },
          }}
        >
          {Array.from(heading, (c, i) => (
            <motion.span
              key={i}
              variants={{ rest: { y: 0 }, over: { y: reduce ? 0 : -2 } }}
            >
              {c === " " ? "\u00a0" : c}
            </motion.span>
          ))}
        </motion.strong>
        <small>{subheading}</small>
        {imgSrc && !reduce && (
          <motion.img
            loading="lazy"
            src={imgSrc}
            alt=""
            style={{ left, top }}
            variants={{
              rest: { opacity: 0, rotate: -12.5, scale: 0.8 },
              over: { opacity: 1, rotate: 12.5, scale: 1 },
            }}
          />
        )}
        <motion.i variants={{ rest: { x: 0 }, over: { x: reduce ? 0 : 5 } }}>
          <FiArrowUpRight />
        </motion.i>
      </motion.div>
    </Link>
  );
}
