import { useEffect, useMemo, useState } from "react";
import { api, type Kpi, type Prediction } from "./api";

const sum = (xs: (number | null)[]) => xs.reduce<number>((s, x) => s + (x ?? 0), 0);
export const avg = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? sum(v) / v.length : null; };
export { sum };

/** Os dados de negócio (gold e ML), pedidos uma vez e atualizados de 5 em 5 min: mudam no máximo de hora a hora. */
export function useBusiness() {
  const [rows, setRows] = useState<Kpi[]>([]);
  const [preds, setPreds] = useState<Prediction[]>([]);
  useEffect(() => {
    const load = () => {
      api.kpis(14).then(setRows).catch(() => setRows([]));
      api.predictions().then(setPreds).catch(() => setPreds([]));
    };
    load();
    const id = setInterval(load, 300_000);
    return () => clearInterval(id);
  }, []);
  return useMemo(() => {
    const days = [...new Set(rows.map((r) => r.production_date))].sort();
    const last7 = new Set(days.slice(-7)), before = new Set(days.slice(-14, -7));
    const cur = rows.filter((r) => last7.has(r.production_date)), prev = rows.filter((r) => before.has(r.production_date));
    const score = avg(cur.map((r) => r.availability));
    return { rows, cur, prev, days: days.slice(-7), preds, score: score == null ? null : score * 100,
             prevScore: avg(prev.map((r) => r.availability)) };
  }, [rows, preds]);
}
export type Business = ReturnType<typeof useBusiness>;
