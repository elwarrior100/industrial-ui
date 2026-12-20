import type { Catalog, Kpi as KpiRow } from "../lib/api";
import { availability, kwhPerM3, sum, type Business } from "../lib/business";
import { Heatmap } from "../components/Heatmap";
import { Chart, seriesColor } from "../lib/chart";
import { hhmm, num, pct } from "../lib/format";
import { css } from "../lib/theme";
import { Kpi } from "../components/Kpi";

type Trust = { release: string | null; connected: boolean; delayS: number | null };
const SHIFTS = ["A", "B", "C"];

/** The manager's view: KPIs from the stable release (gold) and the model's alerts. Ratios over several shifts are the
 *  ratio of the sums (lib/business.ts), so the numbers match Superset for the same period. */
export function Management({ catalog, theme, compact, biz, trust }: { catalog: Catalog; theme: string; compact?: boolean; biz: Business; trust: Trust }) {
  const { rows, cur, prev, days, preds } = biz;
  const pctOf = (v: number | null) => (v == null ? null : v * 100);
  const dayAvail = (d: string, a: string) => availability(cur.filter((r: KpiRow) => r.production_date === d && r.asset_id === a));
  const assets = Object.keys(catalog);
  const alarms = preds.filter((p) => p.alarm).slice(0, 6);
  const axis = { axisLabel: { color: css("--muted"), fontFamily: css("--mono") }, axisLine: { lineStyle: { color: css("--border") } } };
  const tooltip = { trigger: "axis", backgroundColor: css("--surface-2"), borderColor: css("--border"), textStyle: { color: css("--text") } };

  // pump kWh/m³ per day and shift; the bar scale starts at 0.09 so a 5 % difference is visible (labelled below)
  const spec = days.map((d) => ({ d, v: SHIFTS.map((s) => kwhPerM3(cur.filter((r) => r.production_date === d && r.shift === s))) }));
  const byShift = SHIFTS.map((s) => kwhPerM3(cur.filter((r) => r.shift === s)));
  const best = byShift.reduce<number>((b, v, i) => (v != null && (byShift[b] == null || v < byShift[b]!) ? i : b), 0);
  const allV = spec.flatMap((x) => x.v).filter((v): v is number => v != null);
  const lo = allV.length ? Math.min(...allV) * 0.85 : 0, hi = allV.length ? Math.max(...allV) : 1;
  const h = (v: number | null) => (v == null ? 0 : Math.max(2, ((v - lo) / (hi - lo || 1)) * 100));
  const weekday = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short" });

  return (
    <>
      <div className="section-title"><h2>Management</h2><span>last 7 days of the stable release · compared with the 7 before</span></div>
      <div className="grid cols-4">
        <Kpi label="Availability" value={pctOf(availability(cur))} prev={pctOf(availability(prev))} unit="%" />
        <Kpi label="Energy used" value={sum(cur.map((r) => r.energy_kwh)) || null} prev={sum(prev.map((r) => r.energy_kwh)) || null}
             unit="kWh" digits={0} better="down" />
        <Kpi label="Pump specific energy" value={kwhPerM3(cur)} prev={kwhPerM3(prev)} unit="kWh/m³" digits={3} better="down" />
        <Kpi label="Failures" value={cur.length ? sum(cur.map((r) => r.failures)) : null} prev={prev.length ? sum(prev.map((r) => r.failures)) : null} digits={0} better="down" />
      </div>

      <div className="grid cols-2">
        <div className="card">
          <div className="card-head"><div>
            <h3 className="card-title">Pump specific energy by shift</h3>
            <div className="card-sub">kWh per m³ pumped · ratio of the sums, as in Superset · lower is better</div>
          </div></div>
          <div className="legend" style={{ marginBottom: 12 }}>
            {SHIFTS.map((s, i) => <span key={s}><i style={{ background: `var(--s${((i + 2) % 3) + 1})` }} />Shift {s} <span className="mono">{num(byShift[i], 3)}</span></span>)}
          </div>
          <div className="shift-bars" role="img" aria-label={`Pump kWh per cubic metre by shift over 7 days: ${SHIFTS.map((s, i) => `shift ${s} ${num(byShift[i], 3)}`).join(", ")}`}>
            {spec.map(({ d, v }) => (
              <div className="day" key={d}>
                {v.map((x, i) => <span key={i} title={`${d} · shift ${SHIFTS[i]} · ${num(x, 3)} kWh/m³`}
                                       style={{ height: `${h(x)}%`, background: `var(--s${((i + 2) % 3) + 1})` }} />)}
              </div>
            ))}
          </div>
          <div className="shift-days" style={{ marginTop: 8 }}>{spec.map(({ d }) => <span key={d}>{weekday(d)}</span>)}</div>
          <p className="card-sub" style={{ margin: "12px 0 0" }}>
            Week: <b className="mono" style={{ color: "var(--text)" }}>{num(kwhPerM3(cur), 3)} kWh/m³</b>
            {byShift[best] != null && <> · shift {SHIFTS[best]} is the most efficient (<span className="mono">{num(byShift[best], 3)}</span>)</>}
            . Bars start at {num(lo, 3)}, not at zero.
          </p>
        </div>

        <div className="card">
          <div className="card-head"><h3 className="card-title">Can I trust these numbers?</h3></div>
          <div className="rows">
            <div className="row"><div><div>Stable release</div><div className="card-sub mono">{trust.release ?? "—"}</div></div>
              <span className={`chip ${trust.release ? "ok" : "warn"}`}>{trust.release ? "Published" : "Unknown"}</span></div>
            <div className="row"><div><div>Live feed</div><div className="card-sub">{trust.delayS != null ? `newest reading ${num(trust.delayS, 1)} s ago` : "no reading yet"}</div></div>
              <span className={`chip ${trust.connected ? "ok" : "bad"}`}>{trust.connected ? "Connected" : "Down"}</span></div>
            <div className="row"><div><div>Days in this view</div><div className="card-sub">gold days with KPIs, of the last 7</div></div>
              <span className={`chip ${days.length >= 7 ? "ok" : "warn"}`}>{days.length} / 7</span></div>
            <div className="row"><div><div>Business data</div><div className="card-sub">KPIs, predictions and risk from the API</div></div>
              <span className={`chip ${biz.error ? "bad" : "ok"}`}>{biz.error ? "Error" : "Loaded"}</span></div>
            <div className="row"><div><div>Failure model</div><div className="card-sub">being validated live until January 2027</div></div>
              <span className="chip warn">In validation</span></div>
          </div>
        </div>
      </div>

      {!compact && (
        <div className="grid cols-2">
          <div className="card">
            <div className="card-head"><div><h3 className="card-title">Energy by shift</h3><div className="card-sub">kWh per day, stacked by shift</div></div></div>
            <Chart height={260} deps={[rows, theme]} label="Energy per day, stacked by shift, over the last 7 days" option={{
              grid: { left: 52, right: 12, top: 30, bottom: 28 }, tooltip,
              legend: { top: 0, right: 0, textStyle: { color: css("--muted") }, icon: "roundRect" },
              xAxis: { type: "category", data: days.map(weekday), ...axis },
              yAxis: { type: "value", ...axis, splitLine: { lineStyle: { color: css("--grid") } } },
              series: SHIFTS.map((s, i) => ({ name: `Shift ${s}`, type: "bar", stack: "e", barWidth: "46%",
                itemStyle: { color: seriesColor(i + 2), borderRadius: i === SHIFTS.length - 1 ? [4, 4, 0, 0] : 0 },
                data: days.map((d) => Math.round(sum(cur.filter((r) => r.production_date === d && r.shift === s).map((r) => r.energy_kwh)))) })),
            }} />
          </div>
          <div className="card">
            <div className="card-head"><div><h3 className="card-title">Model alerts</h3><div className="card-sub">failure soon (T1), last 24 h</div></div></div>
            <div className="rows">
              {biz.error && <div className="empty" role="alert">Could not read the business data ({biz.error})</div>}
              {!biz.error && alarms.length === 0 && <div className="empty">No alerts in the last 24 h</div>}
              {alarms.map((p) => (
                <div className="row" key={p.asset_id + p.hour_utc}>
                  <span className="chip bad">Alert</span>
                  <b className="mono">{p.asset_id}</b><span className="card-sub">score {num(p.score, 2)} &gt; {num(p.threshold, 2)}</span>
                  <span className="when">{hhmm(p.hour_utc)}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="card span-all">
            <div className="card-head"><div><h3 className="card-title">Failure-risk map</h3><div className="card-sub">failure risk (T1) per hour · the hotter, the closer to the alarm · outline = alert</div></div></div>
            <Heatmap preds={preds} assets={assets} />
          </div>
          <div className="card span-all">
            <div className="card-head"><div><h3 className="card-title">Availability by asset</h3><div className="card-sub">% of planned time running, per day</div></div></div>
            <Chart height={240} deps={[rows, theme]} label="Availability by asset and day over the last 7 days" option={{
              grid: { left: 52, right: 12, top: 30, bottom: 28 }, tooltip: { ...tooltip, valueFormatter: (v: number) => `${pct(v / 100)} %` },
              legend: { top: 0, right: 0, textStyle: { color: css("--muted") }, icon: "roundRect" },
              xAxis: { type: "category", data: days.map(weekday), boundaryGap: false, ...axis },
              yAxis: { type: "value", min: 50, max: 100, ...axis, splitLine: { lineStyle: { color: css("--grid") } } },
              series: assets.map((a, i) => ({ name: a, type: "line", smooth: 0.3, symbolSize: 6, lineStyle: { width: 2 },
                itemStyle: { color: seriesColor(i) },
                data: days.map((d) => { const v = dayAvail(d, a); return v == null ? null : +(v * 100).toFixed(1); }) })),
            }} />
          </div>
        </div>
      )}
    </>
  );
}
