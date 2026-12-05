import { useState, type ReactNode, type MouseEventHandler } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Link } from "react-router-dom";
const MotionLink = motion.create(Link);
type Props = {
  children: ReactNode;
  href?: string;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  className?: string;
  onClick?: MouseEventHandler<HTMLElement>;
};
export function SpotlightButton({
  children,
  href,
  type = "button",
  disabled,
  className = "",
  onClick,
}: Props) {
  const [point, follow] = useState<number | null>(null),
    reduce = useReducedMotion();
  const props = {
    className: "button spotCTA " + className,
    whileTap: reduce || disabled ? undefined : { scale: 0.985 },
    onClick,
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      if (!reduce && !disabled && e.pointerType === "mouse")
        follow(e.clientX - e.currentTarget.getBoundingClientRect().left);
    },
    onPointerLeave: () => follow(null),
  };
  const content = (
    <>
      <motion.i
        aria-hidden
        animate={{ left: point ?? 0, scale: point === null ? 0 : 1 }}
        transition={{ duration: point === null ? 0.1 : 0.25 }}
      />
      <span>{children}</span>
    </>
  );
  return href && !disabled ? (
    <MotionLink to={href} {...props}>
      {content}
    </MotionLink>
  ) : (
    <motion.button type={type} disabled={disabled} {...props}>
      {content}
    </motion.button>
  );
}
