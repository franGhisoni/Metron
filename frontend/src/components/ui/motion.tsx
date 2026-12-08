import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { animate, motion, useInView, useMotionValue, useReducedMotion, type Variants } from "motion/react";

/** Ease used across the app: quick start, soft landing. */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const;

/**
 * Content of a route: rises in on every navigation. Plain CSS (see .page-enter)
 * so the page can never stay hidden if a frame loop is throttled.
 */
export const PageTransition = ({ children, routeKey }: { children: ReactNode; routeKey: string }) => (
  <div key={routeKey} className="page-enter">
    {children}
  </div>
);

const staggerParent: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.04 } },
};

const staggerChild: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: EASE_OUT } },
};

/** Children wrapped in <Reveal> enter one after another. */
export const Stagger = ({ children, className }: { children: ReactNode; className?: string }) => (
  <motion.div className={className} variants={staggerParent} initial="hidden" animate="show">
    {children}
  </motion.div>
);

export const Reveal = ({ children, className }: { children: ReactNode; className?: string }) => (
  <motion.div className={className} variants={staggerChild}>
    {children}
  </motion.div>
);

/**
 * Number that counts from its previous value to the new one. Formatting runs on
 * every frame, so money keeps its currency format while it moves. The text is
 * written straight to the DOM: React never re-renders per frame.
 */
export const CountUp = ({
  value,
  format,
  duration = 0.9,
  className,
}: {
  value: number;
  format: (n: number) => string;
  duration?: number;
  className?: string;
}) => {
  const ref = useRef<HTMLSpanElement>(null);
  const motionValue = useMotionValue(0);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const formatRef = useRef(format);
  formatRef.current = format;

  useLayoutEffect(() => {
    if (ref.current) ref.current.textContent = formatRef.current(motionValue.get());
  });

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const render = (n: number) => {
      node.textContent = formatRef.current(n);
    };
    if (reduce) {
      motionValue.set(value);
      render(value);
      return;
    }
    if (!inView) return;
    const controls = animate(motionValue, value, { duration, ease: EASE_OUT, onUpdate: render });
    return () => controls.stop();
  }, [value, inView, reduce, duration, motionValue]);

  return <span ref={ref} className={className} />;
};

/** Bar that fills up to `ratio` (0..1) when it appears. */
export const ProgressBar = ({
  ratio,
  className,
  barClassName,
  color,
}: {
  ratio: number;
  className?: string;
  barClassName?: string;
  /** Solid color for the bar; defaults to the brand gradient. */
  color?: string;
}) => (
  <div className={className ?? "h-2 overflow-hidden rounded-full bg-slate-950 shadow-[inset_0_1px_3px_rgba(0,0,0,0.6)]"}>
    <motion.div
      className={barClassName ?? "h-full rounded-full bg-gradient-to-r from-brand-400 to-iris-400"}
      style={color ? { backgroundColor: color, boxShadow: `0 0 10px ${color}66` } : undefined}
      initial={{ width: 0 }}
      animate={{ width: `${Math.max(0, Math.min(1, ratio)) * 100}%` }}
      transition={{ duration: 0.8, ease: EASE_OUT }}
    />
  </div>
);
