import type { Catalog, Reading, State } from "../lib/api";
import { Chart, PALETTE } from "../lib/chart";
import { num, STATE_LABEL, TAG_LABEL } from "../lib/format";
import type { Series } from "../lib/live";
import { css } from "../lib/theme";
import { assetIcon } from "./Icons";
import { Animated } from "./Animated";
import { Gauge } from "./Gauge";

type Props = { id: string; meta: Catalog[string]; state?: State; last: Record<string, Reading>; series: Series;
  tick: number; color: string; theme: string };

/** Um ativo: estado, os 4 sinais principais e a potência dos últimos minutos. */
export function AssetCard({ id, meta, state = "no_data", last, series, tick, color, theme }: Props) {
  const tags = Object.keys(meta.tags).filter((t) => t !== "power_kw").slice(0, 3);
  const power = series[`${id}/power_kw`] ?? [];
  return (
    <div className={`card asset-card s-${state}`} style={{ ["--c" as string]: color }}>
      <div className="card-head">
        <div className="asset-icon" style={{ color, background: `color-mix(in srgb, ${color} 14%, transparent)` }}>{assetIcon(meta.type)}</div>
        <div>
          <div className="card-title">{meta.label}</div>
          <div className="card-sub mono">{id}</div>
        </div>
        <span className={`state ${state}`}><span className={`dot ${state === "run" ? "pulse" : ""}`} />{STATE_LABEL[state]}</span>
      </div>
      <div className="asset-body">
      <Gauge ratio={last[`${id}/power_kw`]?.value != null ? last[`${id}/power_kw`].value! / meta.nominal_kw : null} color={color} label={id} />
      <div className="metrics">
        {["power_kw", ...tags].slice(0, 4).map((t) => (
          <div className="metric" key={t}>
            <div className="metric-label">{TAG_LABEL[t] ?? t}</div>
            <div className="metric-value"><Animated value={last[`${id}/${t}`]?.value} digits={t === "speed_rpm" ? 0 : 1} /><small>{meta.tags[t]?.unit}</small></div>
          </div>
        ))}
      </div>
      </div>
      <Chart height={90} deps={[tick, theme]} option={{
        animation: false, grid: { left: 0, right: 0, top: 10, bottom: 0 },
        xAxis: { type: "time", show: false }, yAxis: { type: "value", show: false, scale: true },
        tooltip: { trigger: "axis", backgroundColor: css("--surface-solid"), borderColor: css("--border"),
          textStyle: { color: css("--text") }, valueFormatter: (v: number) => `${num(v, 1)} kW` },
        series: [{ type: "line", data: power, showSymbol: false, smooth: 0.3, lineStyle: { width: 2, color },
          areaStyle: { color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [{ offset: 0, color: color + "55" }, { offset: 1, color: color + "00" }] } } }],
      }} />
    </div>
  );
}
export const assetColor = (i: number) => PALETTE[i % PALETTE.length];
