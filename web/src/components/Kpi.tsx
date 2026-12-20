import { num } from "../lib/format";

/** One big number with its change against the previous period. `better`: whether going up is good ("up") or bad ("down"). */
export function Kpi({ label, value, unit, prev, digits = 1, better = "up" }:
  { label: string; value: number | null; unit?: string; prev?: number | null; digits?: number; better?: "up" | "down" }) {
  let delta = null;
  if (value != null && prev != null && prev !== 0) {
    const d = (value - prev) / Math.abs(prev);
    const good = better === "up" ? d > 0 : d < 0;
    const cls = Math.abs(d) < 0.005 ? "flat" : good ? "up" : "down";
    delta = <span className={`delta ${cls}`}>{d > 0 ? "▲" : d < 0 ? "▼" : "•"} {num(Math.abs(d) * 100, 1)} % vs. the week before</span>;
  }
  return (
    <div className="card">
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{num(value, digits)}{unit && <small>{unit}</small>}</div>
      {delta ?? <span className="delta flat">&nbsp;</span>}
    </div>
  );
}
