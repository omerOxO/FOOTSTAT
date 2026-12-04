import { useEffect, type ReactNode } from "react";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { motion, useReducedMotion } from "motion/react";
gsap.registerPlugin(ScrollTrigger);
export function PageMotion({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) return;
    const lenis = new Lenis({ autoRaf: false, allowNestedScroll: true });
    const tick = (s: number) => lenis.raf(s * 1000);
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(tick);
    const context = gsap.context(() => {
      gsap.utils
        .toArray<HTMLElement>("[data-reveal]")
        .forEach((el) =>
          gsap.from(el, {
            y: 12,
            duration: 0.4,
            scrollTrigger: { trigger: el, start: "top 96%", once: true },
          }),
        );
    });
    return () => {
      context.revert();
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, [reduce]);
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0.6 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.22 }}
    >
      {children}
    </motion.div>
  );
}
export function Hover({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div whileHover={reduce ? undefined : { y: -3 }}>
      {children}
    </motion.div>
  );
}
