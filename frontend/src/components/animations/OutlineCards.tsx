import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
type Item = { label: string; href: string; image?: string };
const PAD = 6;
export function OutlineCards({ items }: { items: Item[] }) {
  const root = useRef<HTMLDivElement>(null),
    [active, set] = useState(-1),
    [box, position] = useState({});
  useEffect(() => {
    const r = root.current,
      b = r?.querySelectorAll("a")[active];
    if (!b || !r) return;
    const measure = () =>
      position({
        left: b.offsetLeft - PAD,
        top: b.offsetTop - PAD,
        width: b.offsetWidth + 2 * PAD,
        height: b.offsetHeight + 2 * PAD,
      });
    measure();
    const o = new ResizeObserver(measure);
    o.observe(r);
    o.observe(b);
    return () => o.disconnect();
  }, [active, items]);
  return (
    <div
      ref={root}
      className="outlineGrid"
      onPointerLeave={() => set(-1)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) set(-1);
      }}
    >
      <i aria-hidden style={{ ...box, opacity: active < 0 ? 0 : 1 }} />
      {items.map((v, i) => (
        <Link
          to={v.href}
          key={v.href}
          onFocus={() => set(i)}
          onPointerEnter={(e) => {
            if (e.pointerType === "mouse") set(i);
          }}
        >
          {v.image && <img alt="" loading="lazy" src={v.image} />}
          <strong>{v.label}</strong>
        </Link>
      ))}
    </div>
  );
}
