import { useState } from "react";
import type { Catalog, Reading, State } from "../lib/api";
import { Chart } from "../lib/chart";
import { num, TAG_LABEL } from "../lib/format";
import type { Series } from "../lib/live";
import { css } from "../lib/theme";
import { AssetCard, assetColor } from "../components/AssetCard";
import { EventFeed } from "../components/EventFeed";
import type { LiveEvent } from "../lib/live";

type Props = { catalog: Catalog; last: Record<string, Reading>; state: Record<string, State>; alarm: Record<string, boolean>;
  series: Series; tick: number; theme: string; compact?: boolean; events: LiveEvent[] };

/** Visão do operador: o estado de cada ativo agora e um sinal à escolha em grande. */
export function Operation({ catalog, last, state, alarm, series, tick, theme, compact, events }: Props) {
  const assets = Object.keys(catalog);
  const [sel, setSel] = useState(`${assets[0]}/flow_rate`);
  const [a, t] = sel.split("/");
  const unit = catalog[a]?.tags[t]?.unit ?? "";
  const color = assetColor(assets.indexOf(a));
  return (
    <>
      <div className="section-title"><h2>Operação</h2><span>ao vivo · atualiza a cada 2 s</span></div>
      <div className="grid cols-3">
        {assets.map((id, i) => (
          <AssetCard key={id} id={id} meta={catalog[id]} state={state[id]} alarm={alarm[id]} last={last} series={series}
                     tick={tick} color={assetColor(i)} theme={theme} />
        ))}
      </div>
      {!compact && (
        <div className="grid cols-2" style={{ marginTop: 16 }}>
        <div className="card">
          <div className="card-head">
            <div>
              <div className="card-title">{TAG_LABEL[t] ?? t} · {a}</div>
              <div className="card-sub">últimos minutos · agora {num(last[sel]?.value, 2)} {unit}</div>
            </div>
            <select className="chip" style={{ marginLeft: "auto" }} value={sel} aria-label="Sinal no gráfico" onChange={(e) => setSel(e.target.value)}>
              {assets.flatMap((id) => Object.keys(catalog[id].tags).map((tag) => (
                <option key={`${id}/${tag}`} value={`${id}/${tag}`}>{id} · {TAG_LABEL[tag] ?? tag}</option>)))}
            </select>
          </div>
          <Chart height={280} deps={[tick, sel, theme]} label={`${TAG_LABEL[t] ?? t} de ${a} nos últimos minutos: agora ${num(last[sel]?.value, 2)} ${unit}`} option={{
            animation: false, grid: { left: 48, right: 16, top: 16, bottom: 28 },
            xAxis: { type: "time", axisLine: { lineStyle: { color: css("--grid") } }, axisLabel: { color: css("--muted") },
              splitLine: { show: false } },
            yAxis: { type: "value", scale: true, axisLabel: { color: css("--muted") },
              splitLine: { lineStyle: { color: css("--grid") } } },
            tooltip: { trigger: "axis", backgroundColor: css("--surface-solid"), borderColor: css("--border"),
              textStyle: { color: css("--text") }, valueFormatter: (v: number) => `${num(v, 2)} ${unit}` },
            series: [{ type: "line", data: series[sel] ?? [], showSymbol: false, smooth: 0.25,
              lineStyle: { width: 2.5, color },
              areaStyle: { color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1,
                colorStops: [{ offset: 0, color: color + "40" }, { offset: 1, color: color + "00" }] } } }],
          }} />
        </div>
        <EventFeed events={events} />
        </div>
      )}
    </>
  );
}
