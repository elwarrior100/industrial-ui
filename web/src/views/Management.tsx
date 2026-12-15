import type { Catalog, Kpi as KpiRow } from "../lib/api";
import { availability, kwhPerM3, sum, type Business } from "../lib/business";
import { Heatmap } from "../components/Heatmap";
import { Chart, PALETTE } from "../lib/chart";
import { hhmm, num, pct } from "../lib/format";
import { css } from "../lib/theme";
import { Kpi } from "../components/Kpi";

/** Visão do gestor: KPIs da release estável (gold) e os alertas do modelo. Os rácios de vários turnos são o rácio das
 *  somas (lib/business.ts), por isso os números batem com os do Superset para o mesmo período. */
export function Management({ catalog, theme, compact, biz }: { catalog: Catalog; theme: string; compact?: boolean; biz: Business }) {
  const { rows, cur, prev, days, preds } = biz;
  const pctOf = (v: number | null) => (v == null ? null : v * 100);
  const dayAvail = (d: string, a: string) => availability(cur.filter((r: KpiRow) => r.production_date === d && r.asset_id === a));
  const assets = Object.keys(catalog);
  const shifts = ["A", "B", "C"];
  const alarms = preds.filter((p) => p.alarm).slice(0, 6);
  const axis = { axisLabel: { color: css("--muted") }, axisLine: { lineStyle: { color: css("--grid") } } };
  const tooltip = { trigger: "axis", backgroundColor: css("--surface-solid"), borderColor: css("--border"), textStyle: { color: css("--text") } };

  return (
    <>
      <div className="section-title"><h2>Gestão</h2><span>últimos 7 dias da release estável · comparação com os 7 anteriores</span></div>
      <div className="grid cols-4">
        <Kpi label="Disponibilidade" value={pctOf(availability(cur))} prev={pctOf(availability(prev))} unit="%" />
        <Kpi label="Energia consumida" value={sum(cur.map((r) => r.energy_kwh)) || null} prev={sum(prev.map((r) => r.energy_kwh)) || null}
             unit="kWh" digits={0} better="down" />
        <Kpi label="Consumo específico da bomba" value={kwhPerM3(cur)} prev={kwhPerM3(prev)} unit="kWh/m³" digits={3} better="down" />
        <Kpi label="Avarias" value={cur.length ? sum(cur.map((r) => r.failures)) : null} prev={prev.length ? sum(prev.map((r) => r.failures)) : null} digits={0} better="down" />
      </div>
      {!compact && (
        <div className="grid cols-2" style={{ marginTop: 16 }}>
          <div className="card">
            <div className="card-head"><div><div className="card-title">Energia por turno</div><div className="card-sub">kWh por dia, empilhado por turno</div></div></div>
            <Chart height={260} deps={[rows, theme]} label="Energia por dia, empilhada por turno, nos últimos 7 dias" option={{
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
            <div className="card-head"><div><div className="card-title">Alertas do modelo</div><div className="card-sub">avaria em breve (T1), últimas 24 h</div></div></div>
            <div className="list">
              {biz.error && <div className="empty" role="alert">Não consegui ler os dados de negócio ({biz.error})</div>}
              {!biz.error && alarms.length === 0 && <div className="empty">Sem alertas nas últimas 24 h ✓</div>}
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
            <div className="card-head"><div><div className="card-title">Mapa do risco de avaria</div><div className="card-sub">risco de avaria (T1) por hora · quanto mais quente, mais perto do alarme · contorno = alerta</div></div></div>
            <Heatmap preds={preds} assets={assets} />
          </div>
          <div className="card" style={{ gridColumn: "1 / -1" }}>
            <div className="card-head"><div><div className="card-title">Disponibilidade por ativo</div><div className="card-sub">% do tempo planeado a trabalhar, por dia</div></div></div>
            <Chart height={240} deps={[rows, theme]} label="Disponibilidade por ativo e por dia, nos últimos 7 dias" option={{
              grid: { left: 48, right: 12, top: 30, bottom: 28 }, tooltip: { ...tooltip, valueFormatter: (v: number) => `${pct(v / 100)} %` },
              legend: { top: 0, right: 0, textStyle: { color: css("--muted") }, icon: "roundRect" },
              xAxis: { type: "category", data: days.map((d) => d.slice(5)), boundaryGap: false, ...axis },
              yAxis: { type: "value", min: 50, max: 100, ...axis, splitLine: { lineStyle: { color: css("--grid") } } },
              series: assets.map((a, i) => ({ name: a, type: "line", smooth: 0.3, symbolSize: 7, lineStyle: { width: 2.5 },
                itemStyle: { color: PALETTE[i] },
                data: days.map((d) => { const v = dayAvail(d, a); return v == null ? null : +(v * 100).toFixed(1); }) })),
            }} />
          </div>
        </div>
      )}
    </>
  );
}
