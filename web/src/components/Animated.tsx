import { useEffect, useRef, useState } from "react";
import { num } from "../lib/format";

/** Um número que desliza até ao valor novo (≈400 ms), em vez de saltar. */
export function Animated({ value, digits = 1 }: { value: number | null | undefined; digits?: number }) {
  const [shown, setShown] = useState(value ?? null);
  const from = useRef(value ?? 0);
  useEffect(() => {
    if (value == null) { setShown(null); return; }
    const start = performance.now(), a = from.current, b = value;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / 400), e = 1 - Math.pow(1 - k, 3);
      setShown(a + (b - a) * e);
      if (k < 1) raf = requestAnimationFrame(step); else from.current = b;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{num(shown, digits)}</>;
}
