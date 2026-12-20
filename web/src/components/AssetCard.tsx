import type { Catalog, Reading, State } from "../lib/api";
import { ASSET_LABEL, num, STATE_LABEL, TAG_LABEL } from "../lib/format";
import type { Series } from "../lib/live";
import { assetIcon } from "./Icons";
import { Animated } from "./Animated";

type Props = { id: string; meta: Catalog[string]; state?: State; alarm?: boolean; last: Record<string, Reading>;
  series: Series; color: string; focus?: boolean };

/** A tiny line of the last minutes, in plain SVG (an ECharts instance per signal would be 9 canvases for 9 squiggles). */
export function Spark({ points, color, label }: { points: [number, number | null][]; color: string; label: string }) {
  const ys = points.map((p) => p[1]).filter((v): v is number => v != null);
  if (ys.length < 2) return <svg className="spark" aria-hidden="true" />;
  const lo = Math.min(...ys), hi = Math.max(...ys), span = hi - lo || 1;
  const pts = ys.map((y, i) => `${((i / (ys.length - 1)) * 110).toFixed(1)},${(29 - ((y - lo) / span) * 26).toFixed(1)}`).join(" ");
  return <svg className="spark" viewBox="0 0 110 32" role="img" aria-label={label}><polyline points={pts} style={{ stroke: color }} /></svg>;
}

/** One asset: equipment state, alarm, load against its reference power, and three signals with their last minutes. */
export function AssetCard({ id, meta, state = "no_data", alarm = false, last, series, color, focus }: Props) {
  const tags = ["power_kw", ...Object.keys(meta.tags).filter((t) => t !== "power_kw")].slice(0, 4);
  const kw = last[`${id}/power_kw`]?.value;
  const load = kw != null ? kw / meta.nominal_kw : null;
  const loadTone = load == null ? "" : load > 0.92 ? "bad" : load > 0.8 ? "warn" : "";
  const name = ASSET_LABEL[meta.type] ?? meta.label;
  return (
    <section id={`asset-${id}`} className={`card asset-card s-${state} ${focus ? "focus" : ""}`} aria-label={`${name} (${id})`}>
      <div className="card-head">
        <div className="asset-icon" aria-hidden="true" style={{ color }}>{assetIcon(meta.type)}</div>
        <div>
          <h3 className="id">{id}</h3>
          <div className="card-sub">{name}</div>
        </div>
        <span className={`chip state ${state}`}><span className={`dot ${state === "run" ? "pulse" : ""}`} aria-hidden="true" />{STATE_LABEL[state]}</span>
      </div>
      {alarm && <div className="alarm-banner" role="status">Equipment alarm on: vibration or temperature above its limit</div>}
      <div className="load">
        <span>Load</span>
        <span className="bar" aria-hidden="true"><span className={loadTone} style={{ width: `${Math.min(1, load ?? 0) * 100}%` }} /></span>
        <span className="mono">{load == null ? "—" : `${Math.round(load * 100)}%`}</span>
      </div>
      <dl>
        {tags.map((t) => {
          const v = last[`${id}/${t}`]?.value, unit = meta.tags[t]?.unit ?? "";
          return (
            <div className="signal" key={t}>
              <div>
                <dt>{TAG_LABEL[t] ?? t}</dt>
                <dd><Animated value={v} digits={t === "speed_rpm" ? 0 : t === "vibration_rms" ? 2 : 1} /><small>{unit}</small></dd>
              </div>
              <Spark points={series[`${id}/${t}`] ?? []} color={color} label={`${TAG_LABEL[t] ?? t} of ${id} over the last minutes, now ${num(v, 1)} ${unit}`} />
            </div>
          );
        })}
      </dl>
    </section>
  );
}
