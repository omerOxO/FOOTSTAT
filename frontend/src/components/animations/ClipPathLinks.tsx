import { useAnimate, useReducedMotion } from "motion/react";
import { useId, type ReactNode, type PointerEvent } from "react";
import { Link } from "react-router-dom";
const NO_CLIP = "polygon(0 0,100% 0,100% 100%,0 100%)",
  BOTTOM_RIGHT_CLIP = "polygon(100% 100%,100% 100%,100% 100%,100% 100%)",
  TOP_RIGHT_CLIP = "polygon(100% 0,100% 0,100% 0,100% 0)",
  BOTTOM_LEFT_CLIP = "polygon(0 100%,0 100%,0 100%,0 100%)",
  TOP_LEFT_CLIP = "polygon(0 0,0 0,0 0,0 0)";
type Item = { label: string; href: string; icon: ReactNode };
function Tile({ item }: { item: Item }) {
  const [scope, animate] = useAnimate(),
    reduce = useReducedMotion(),
    id = useId();
  function reveal(e: PointerEvent<HTMLAnchorElement>, enter: boolean) {
    if (reduce || e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top;
    const distances = [y, r.width - x, r.height - y, x];
    const side = distances.indexOf(Math.min(...distances));
    const edge = [
      TOP_LEFT_CLIP,
      TOP_RIGHT_CLIP,
      BOTTOM_RIGHT_CLIP,
      BOTTOM_LEFT_CLIP,
    ][side];
    void animate(
      scope.current,
      { clipPath: enter ? [edge, NO_CLIP] : [NO_CLIP, edge] },
      { duration: 0.24 },
    );
  }
  return (
    <Link
      to={item.href}
      aria-label={item.label}
      aria-describedby={id}
      className="clipTile"
      onPointerEnter={(e) => reveal(e, true)}
      onPointerLeave={(e) => reveal(e, false)}
    >
      <i aria-hidden ref={scope} />
      <span>{item.icon}</span>
      <small id={id}>{item.label}</small>
    </Link>
  );
}
export function ClipPathLinks({ items }: { items: Item[] }) {
  return (
    <nav className="clipGrid" aria-label="League quick access">
      {items.map((i) => (
        <Tile key={i.href} item={i} />
      ))}
    </nav>
  );
}
