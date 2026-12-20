import { useEffect, useState } from "react";
import type { Catalog, Reading, State } from "../lib/api";
import { Chart, seriesColor } from "../lib/chart";
import { num, TAG_LABEL } from "../lib/format";
import type { LiveEvent, Series } from "../lib/live";
import { css } from "../lib/theme";
import { AssetCard } from "../components/AssetCard";
import { EventFeed } from "../components/EventFeed";

type Props = { catalog: Catalog; last: Record<string, Reading>; state: Record<string, State>; alarm: Record<string, boolean>;
  series: Series; tick: number; theme: string; compact?: boolean; events: LiveEvent[]; focus: string };

/** The operator's view: each asset's state now, and one signal of your choice drawn large. */
export function Operation({ catalog, last, state, alarm, series, tick, theme, compact, events, focus }: Props) {
  const assets = Object.keys(catalog);
  const firstTag = (a: string) => `${a}/${Object.keys(catalog[a]?.tags ?? {})[0] ?? "power_kw"}`;
  const [sel, setSel] = useState(firstTag(focus));
  useEffect(() => { setSel(firstTag(focus)); }, [focus]);   // picking an asset on the schematic follows here too
  const [a, t] = sel.split("/");
  const unit = catalog[a]?.tags[t]?.unit ?? "";
  const color = seriesColor(Math.max(0, assets.indexOf(a)));
  return (
    <>
      <div className="section-title"><h2>Assets</h2><span>live · updates every 2 s</span></div>
      <div className="grid cols-3">
        {assets.map((id, i) => (
          <AssetCard key={id} id={id} meta={catalog[id]} state={state[id]} alarm={alarm[id]} last={last} series={series}
                     color={`var(--s${(i % 3) + 1})`} focus={focus === id} />
        ))}
      </div>
      {!compact && (
        <div className="grid cols-2">
          <div className="card">
            <div className="card-head">
              <div>
                <h3 className="card-title">{TAG_LABEL[t] ?? t} · <span className="mono">{a}</span></h3>
                <div className="card-sub">last few minutes · now <span className="mono">{num(last[sel]?.value, 2)} {unit}</span></div>
              </div>
              <label className="sr-only" htmlFor="signal-pick">Signal on the chart</label>
              <select id="signal-pick" className="icon-btn" style={{ marginLeft: "auto" }} value={sel} onChange={(e) => setSel(e.target.value)}>
                {assets.flatMap((id) => Object.keys(catalog[id].tags).map((tag) => (
                  <option key={`${id}/${tag}`} value={`${id}/${tag}`}>{id} · {TAG_LABEL[tag] ?? tag}</option>)))}
              </select>
            </div>
            <Chart height={280} deps={[tick, sel, theme]} label={`${TAG_LABEL[t] ?? t} of ${a} over the last minutes: now ${num(last[sel]?.value, 2)} ${unit}`} option={{
              animation: false, grid: { left: 52, right: 16, top: 16, bottom: 28 },
              xAxis: { type: "time", axisLine: { lineStyle: { color: css("--border") } },
                axisLabel: { color: css("--muted"), fontFamily: css("--mono") }, splitLine: { show: false } },
              yAxis: { type: "value", scale: true, axisLabel: { color: css("--muted"), fontFamily: css("--mono") },
                splitLine: { lineStyle: { color: css("--grid") } } },
              tooltip: { trigger: "axis", backgroundColor: css("--surface-2"), borderColor: css("--border"),
                textStyle: { color: css("--text") }, valueFormatter: (v: number) => `${num(v, 2)} ${unit}` },
              series: [{ type: "line", data: series[sel] ?? [], showSymbol: false, smooth: 0.25, lineStyle: { width: 2, color },
                areaStyle: { color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1,
                  colorStops: [{ offset: 0, color: color + "33" }, { offset: 1, color: color + "00" }] } } }],
            }} />
          </div>
          <EventFeed events={events} />
        </div>
      )}
    </>
  );
}
