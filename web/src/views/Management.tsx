import { useEffect, useMemo, useState } from "react";
import { api, type Catalog, type Kpi as KpiRow, type Prediction } from "../lib/api";
import { Chart, PALETTE } from "../lib/chart";
import { hhmm, num, pct } from "../lib/format";
import { css } from "../lib/theme";
import { Kpi } from "../components/Kpi";

const sum = (xs: (number | null)[]) => xs.reduce<number>((s, x) => s + (x ?? 0), 0);
const avg = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? sum(v) / v.length : null; };

/** Visão do gestor: KPIs da release estável (gold) e os alertas do modelo. Os números são os do Superset. */
export function Management({ catalog, theme, compact }: { catalog: Catalog; theme: string; compact?: boolean }) {
  const [rows, setRows] = useState<KpiRow[]>([]);
  const [preds, setPreds] = useState<Prediction[]>([]);
  useEffect(() => {
    api.kpis(14).then(setRows).catch(() => setRows([]));
    api.predictions().then(setPreds).catch(() => setPreds([]));
  }, []);

  const { cur, prev, days } = useMemo(() => {
    const days = [...new Set(rows.map((r) => r.production_date))].sort();
    const last7 = new Set(days.slice(-7)), before = new Set(days.slice(-14, -7));
    return { cur: rows.filter((r) => last7.has(r.production_date)), prev: rows.filter((r) => before.has(r.production_date)),
             days: days.slice(-7) };
  }, [rows]);

  const kwhm3 = (rs: KpiRow[]) => { const p = rs.filter((r) => r.asset_id === "PUMP-01");
    const v = sum(p.map((r) => r.volume_m3)); return v ? sum(p.map((r) => r.energy_kwh)) / v : null; };
  const assets = Object.keys(catalog);
  const shifts = ["A", "B", "C"];
  const alarms = preds.filter((p) => p.alarm).slice(0, 6);
  const axis = { axisLabel: { color: css("--muted") }, axisLine: { lineStyle: { color: css("--grid") } } };
  const tooltip = { trigger: "axis", backgroundColor: css("--surface-solid"), borderColor: css("--border"), textStyle: { color: css("--text") } };

  return (
    <>
      <div className="section-title"><h2>Gestão</h2><span>últimos 7 dias da release estável · comparação com os 7 anteriores</span></div>
      <div className="grid cols-4">
        <Kpi label="Disponibilidade média" value={avg(cur.map((r) => r.availability)) != null ? avg(cur.map((r) => r.availability))! * 100 : null}
             prev={avg(prev.map((r) => r.availability)) != null ? avg(prev.map((r) => r.availability))! * 100 : null} unit="%" />
        <Kpi label="Energia consumida" value={sum(cur.map((r) => r.energy_kwh)) || null} prev={sum(prev.map((r) => r.energy_kwh)) || null}
             unit="kWh" digits={0} better="down" />
        <Kpi label="Consumo específico da bomba" value={kwhm3(cur)} prev={kwhm3(prev)} unit="kWh/m³" digits={3} better="down" />
        <Kpi label="Avarias" value={sum(cur.map((r) => r.failures))} prev={sum(prev.map((r) => r.failures))} digits={0} better="down" />
      </div>
      {!compact && (
        <div className="grid cols-2" style={{ marginTop: 16 }}>
          <div className="card">
            <div className="card-head"><div><div className="card-title">Energia por turno</div><div className="card-sub">kWh por dia, empilhado por turno</div></div></div>
            <Chart height={260} deps={[rows, theme]} option={{
              grid: { left: 48, right: 12, top: 30, bottom: 28 }, tooltip,
              legend: { top: 0, right: 0, textStyle: { color: css("--muted") }, icon: "roundRect" },
              xAxis: { type: "category", data: days.map((d) => d.slice(5)), ...axis },
              yAxis: { type: "value", ...axis, splitLine: { lineStyle: { color: css("--grid") } } },
              series: shifts.map((s, i) => ({ name: `Turno ${s}`, type: "bar", stack: "e", barWidth: "46%",
                itemStyle: { color: PALETTE[i], borderRadius: i === shifts.length - 1 ? [6, 6, 0, 0] : 0 },
                data: days.map((d) => Math.round(sum(cur.filter((r) => r.production_date === d && r.shift === s).map((r) => r.energy_kwh)))) })),
            }} />
          </div>
          <div className="card">
            <div className="card-head"><div><div className="card-title">Alertas do modelo</div><div className="card-sub">deteção de anomalias (T1), últimas 24 h</div></div></div>
            <div className="list">
              {alarms.length === 0 && <div className="empty">Sem alertas nas últimas 24 h ✓</div>}
              {alarms.map((p) => (
                <div className="list-row" key={p.asset_id + p.hour_utc}>
                  <span className="state fault" style={{ marginLeft: 0 }}><span className="dot" />alerta</span>
                  <b>{p.asset_id}</b><span className="card-sub">score {num(p.score, 2)} &gt; {num(p.threshold, 2)}</span>
                  <span className="when">{hhmm(p.hour_utc)}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="card" style={{ gridColumn: "1 / -1" }}>
            <div className="card-head"><div><div className="card-title">Disponibilidade por ativo</div><div className="card-sub">% do tempo planeado a trabalhar, por dia</div></div></div>
            <Chart height={240} deps={[rows, theme]} option={{
              grid: { left: 48, right: 12, top: 30, bottom: 28 }, tooltip: { ...tooltip, valueFormatter: (v: number) => `${pct(v / 100)} %` },
              legend: { top: 0, right: 0, textStyle: { color: css("--muted") }, icon: "roundRect" },
              xAxis: { type: "category", data: days.map((d) => d.slice(5)), boundaryGap: false, ...axis },
              yAxis: { type: "value", min: 50, max: 100, ...axis, splitLine: { lineStyle: { color: css("--grid") } } },
              series: assets.map((a, i) => ({ name: a, type: "line", smooth: 0.3, symbolSize: 7, lineStyle: { width: 2.5 },
                itemStyle: { color: PALETTE[i] },
                data: days.map((d) => { const v = avg(cur.filter((r) => r.production_date === d && r.asset_id === a).map((r) => r.availability)); return v == null ? null : +(v * 100).toFixed(1); }) })),
            }} />
          </div>
        </div>
      )}
    </>
  );
}
