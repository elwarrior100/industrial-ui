import { useEffect, useRef, useState } from "react";
import { num } from "../lib/format";

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A number that glides to its new value (~400 ms) instead of jumping; jumps straight there under reduced motion. */
export function Animated({ value, digits = 1 }: { value: number | null | undefined; digits?: number }) {
  const [shown, setShown] = useState(value ?? null);
  const from = useRef(value ?? 0);
  useEffect(() => {
    if (value == null) { setShown(null); return; }
    if (still()) { setShown(value); from.current = value; return; }
    const start = performance.now(), a = from.current, b = value;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / 400), e = 1 - Math.pow(1 - k, 3);
      const v = a + (b - a) * e;
      setShown(v);
      from.current = v;            // interrupted half-way, the next one starts from here (no jump)
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{num(shown, digits)}</>;
}
