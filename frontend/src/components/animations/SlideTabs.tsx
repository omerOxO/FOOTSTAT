import { useEffect, useId, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
export function SlideTabs({
  tabs,
  value,
  onChange,
  label,
  panelId,
}: {
  tabs: readonly string[];
  value: string;
  onChange: (s: string) => void;
  label: string;
  panelId: string;
}) {
  const root = useRef<HTMLDivElement>(null),
    [hover, setHover] = useState<string | null>(null),
    [box, boxTo] = useState({ x: 0, width: 0 }),
    reduce = useReducedMotion(),
    id = useId();
  useEffect(() => {
    const node = root.current;
    if (!node) return;
    const update = () => {
      const button = Array.from(node.querySelectorAll("button")).find(
        (b) => b.textContent === (hover ?? value),
      );
      if (button) boxTo({ x: button.offsetLeft, width: button.offsetWidth });
    };
    const observer = new ResizeObserver(update);
    observer.observe(node);
    node.querySelectorAll("button").forEach((b) => observer.observe(b));
    update();
    return () => observer.disconnect();
  }, [value, hover]);
  return (
    <div
      role="tablist"
      aria-label={label}
      className="slideTabs"
      ref={root}
      onPointerLeave={() => setHover(null)}
    >
      <motion.i
        aria-hidden
        animate={box}
        transition={{ duration: reduce ? 0 : 0.18 }}
      />
      {tabs.map((t, i) => (
        <button
          key={t}
          role="tab"
          id={id + i}
          aria-controls={panelId}
          aria-selected={t === value}
          tabIndex={t === value ? 0 : -1}
          onPointerEnter={(e) => {
            if (e.pointerType === "mouse") setHover(t);
          }}
          onClick={() => onChange(t)}
          onKeyDown={(e) => {
            const next =
              e.key === "ArrowRight"
                ? (i + 1) % tabs.length
                : e.key === "ArrowLeft"
                  ? (i + tabs.length - 1) % tabs.length
                  : e.key === "Home"
                    ? 0
                    : e.key === "End"
                      ? tabs.length - 1
                      : -1;
            if (next >= 0) {
              e.preventDefault();
              setHover(null);
              onChange(tabs[next]);
              root.current?.querySelectorAll("button")[next].focus();
            }
          }}
        >
          {t}
        </button>
      ))}
    </div>
  );
}
