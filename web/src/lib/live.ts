import { useEffect, useRef, useState } from "react";
import type { Reading, State } from "./api";

export type LiveEvent = { at: number; asset: string; from: State | null; to: State };
const KEEP = 150; // pontos por sinal na memória do browser (~5 min a 2 s)

export type Series = Record<string, [number, number | null][]>; // "ASSET/tag" -> [[ms, valor], ...]

/** Liga-se ao stream ao vivo (SSE). O browser volta a ligar sozinho se a ligação cair. */
export function useLive() {
  const [last, setLast] = useState<Record<string, Reading>>({});
  const [state, setState] = useState<Record<string, State>>({});
  const [connected, setConnected] = useState(false);
  const series = useRef<Series>({});
  const prevState = useRef<Record<string, State>>({});
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const es = new EventSource("/api/live/stream");
    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);
    es.onmessage = (e) => {
      const msg = JSON.parse(e.data) as { live: Reading[]; state: Record<string, State> };
      const next: Record<string, Reading> = {};
      for (const r of msg.live) {
        const k = `${r.asset}/${r.tag}`;
        next[k] = r;
        const s = (series.current[k] ??= []);
        const t = r.time * 1000;
        if (!s.length || s[s.length - 1][0] < t) s.push([t, r.value]);
        if (s.length > KEEP) s.splice(0, s.length - KEEP);
      }
      setLast(next);
      const changes: LiveEvent[] = [];
      for (const [a, st] of Object.entries(msg.state)) {
        const before = prevState.current[a] ?? null;
        if (before !== st) changes.push({ at: Date.now(), asset: a, from: before, to: st });
      }
      prevState.current = msg.state;
      if (changes.length) setEvents((ev) => [...changes.reverse(), ...ev].slice(0, 30));
      setState(msg.state);
      setTick((n) => n + 1);
    };
    return () => es.close();
  }, []);

  return { last, state, connected, series: series.current, tick, events };
}
