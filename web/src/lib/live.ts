import { useEffect, useRef, useState } from "react";
import type { LiveMessage, Reading, State } from "./api";

export type LiveEvent = { at: number; asset: string; from: State | null; to: State };
const KEEP = 150; // pontos por sinal na memória do browser (~5 min a 2 s)
const SILENT_MS = 10_000; // sem nenhuma mensagem há mais do que isto: a ligação está morta, mesmo sem erro do browser

export type Series = Record<string, [number, number | null][]>; // "ASSET/tag" -> [[ms, valor], ...]

/** Liga-se ao stream ao vivo (SSE). O browser volta a ligar sozinho se a ligação cair. `connected` só é verdade
 *  enquanto chegam mensagens com dados; `error` diz porque não (a base em baixo, a ligação perdida). */
export function useLive() {
  const [last, setLast] = useState<Record<string, Reading>>({});
  const [state, setState] = useState<Record<string, State>>({});
  const [alarm, setAlarm] = useState<Record<string, boolean>>({});
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const series = useRef<Series>({});
  const prevState = useRef<Record<string, State>>({});
  const lastMsg = useRef(0);
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const es = new EventSource("/api/live/stream");
    es.onerror = () => { setConnected(false); setError("ligação perdida; a tentar de novo"); };
    es.onmessage = (e) => {
      lastMsg.current = Date.now();
      let msg: Partial<LiveMessage> & { error?: string };
      try { msg = JSON.parse(e.data); } catch { return; }
      if (msg.error || !msg.live || !msg.state) { setConnected(false); setError(msg.error ?? "resposta inválida"); return; }
      setConnected(true); setError(null);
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
      setAlarm(msg.alarm ?? {});
      setTick((n) => n + 1);
    };
    const watchdog = setInterval(() => {
      if (lastMsg.current && Date.now() - lastMsg.current > SILENT_MS) { setConnected(false); setError("sem dados há mais de 10 s"); }
    }, 2_000);
    return () => { clearInterval(watchdog); es.close(); };
  }, []);

  return { last, state, alarm, connected, error, series: series.current, tick, events };
}
