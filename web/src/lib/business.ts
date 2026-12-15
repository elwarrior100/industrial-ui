import { useEffect, useMemo, useState } from "react";
import { api, type Kpi, type Prediction, type RiskResponse } from "./api";

export const sum = (xs: (number | null | undefined)[]) => xs.reduce<number>((s, x) => s + (x ?? 0), 0);

// Rácios de vários turnos ou dias: SEMPRE o rácio das somas, como o gold e o Superset (ADR-026 §1.1 do modbus).
// A média dos rácios faria um turno quase parado pesar tanto como um turno cheio, e a página não bateria com o BI.
const ratio = (num: number, den: number) => (den > 0 ? num / den : null);
/** Disponibilidade: Σ run_planned_s ÷ Σ planned_with_data_s (fração 0–1). */
export const availability = (rs: Kpi[]) => ratio(sum(rs.map((r) => r.run_planned_s)), sum(rs.map((r) => r.planned_with_data_s)));
/** kWh/m³ da bomba: Σ energia ÷ Σ volume, só nas linhas com potência medida e volume (como no gold). */
export const kwhPerM3 = (rs: Kpi[]) => {
  const p = rs.filter((r) => r.asset_id === "PUMP-01" && (r.energy_s ?? 0) > 0 && (r.volume_m3 ?? 0) > 0);
  return ratio(sum(p.map((r) => r.energy_kwh)), sum(p.map((r) => r.volume_m3)));
};
/** MTBF (h): Σ run_s ÷ 3600 ÷ Σ avarias; vazio (nunca 0) sem avarias. */
export const mtbfHours = (rs: Kpi[]) => { const f = sum(rs.map((r) => r.failures)); return f > 0 ? sum(rs.map((r) => r.run_s)) / 3600 / f : null; };

/** Os dados de negócio (gold e ML), pedidos uma vez e atualizados de 5 em 5 min: mudam no máximo de hora a hora. */
export function useBusiness() {
  const [rows, setRows] = useState<Kpi[]>([]);
  const [preds, setPreds] = useState<Prediction[]>([]);
  const [risk, setRisk] = useState<RiskResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const load = () => {
      api.kpis(14).then((r) => { setRows(r); setError(null); }).catch((e: Error) => setError(e.message));
      api.predictions().then(setPreds).catch((e: Error) => setError(e.message));
      api.risk().then(setRisk).catch((e: Error) => setError(e.message));
    };
    load();
    const id = setInterval(load, 300_000);
    return () => clearInterval(id);
  }, []);
  return useMemo(() => {
    const days = [...new Set(rows.map((r) => r.production_date))].sort();
    const last7 = new Set(days.slice(-7)), before = new Set(days.slice(-14, -7));
    const cur = rows.filter((r) => last7.has(r.production_date)), prev = rows.filter((r) => before.has(r.production_date));
    const pctOf = (v: number | null) => (v == null ? null : v * 100);
    // score e prevScore em % (0–100), os dois na mesma escala
    return { rows, cur, prev, days: days.slice(-7), preds, risk, error,
             score: pctOf(availability(cur)), prevScore: pctOf(availability(prev)) };
  }, [rows, preds, risk, error]);
}
export type Business = ReturnType<typeof useBusiness>;
