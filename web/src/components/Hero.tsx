import type { Catalog, Reading, Shift, State } from "../lib/api";
import type { Business } from "../lib/business";
import { ASSET_ROLE, num, STATE_LABEL } from "../lib/format";
import { currentShift } from "../lib/shift";
import { Animated } from "./Animated";

type Props = { biz: Business; shifts: Shift[]; timezone: string; now: Date; catalog: Catalog; last: Record<string, Reading>;
  state: Record<string, State>; focus: string; onFocus: (id: string) => void };

const STATE_TONE: Record<State, string> = { run: "ok", starting: "", standby: "", stopped: "warn", maintenance: "warn", fault: "bad", no_data: "bad" };

/** One sentence that says what is going on, written from the live states and the model's risk levels. */
function sentence(catalog: Catalog, state: Record<string, State>, biz: Business) {
  const ids = Object.keys(catalog);
  const bad = ids.filter((a) => state[a] === "fault" || state[a] === "no_data");
  const idle = ids.filter((a) => state[a] && !["run", "fault", "no_data"].includes(state[a]));
  const risky = ids.filter((a) => ["alto", "medio"].includes(biz.risk?.assets[a]?.level ?? ""));
  const parts: string[] = [];
  if (!Object.keys(state).length) return "Waiting for the live feed…";
  if (!bad.length && !idle.length) parts.push(ids.length === 3 ? "All three assets are running." : "Every asset is running.");
  for (const a of bad) parts.push(`${a}: ${STATE_LABEL[state[a]].toLowerCase()}.`);
  for (const a of idle) parts.push(`${a} is ${STATE_LABEL[state[a]].toLowerCase()}.`);
  parts.push(risky.length ? `The failure model flags ${risky.join(" and ")}.` : "The failure model sees nothing unusual.");
  return parts.join(" ");
}

/** The top of the page: plant availability in big numbers with what is happening now, and the line drawn as a live
 *  schematic. Each asset on the schematic is a button: it highlights that asset's card further down. */
export function Hero({ biz, shifts, timezone, now, catalog, last, state, focus, onFocus }: Props) {
  const sh = shifts.length ? currentShift(shifts, now, timezone) : null;
  const totalKw = Object.values(last).filter((r) => r.tag === "power_kw").reduce((s, r) => s + (r.value ?? 0), 0);
  const alerts = Object.values(biz.risk?.assets ?? {}).filter((r) => r.level === "alto").length;
  const d = biz.score != null && biz.prevScore != null ? biz.score - biz.prevScore : null;   // percentage points
  const v = (a: string, t: string) => last[`${a}/${t}`]?.value;
  const running = (a: string) => state[a] === "run";

  const nodes = [
    { id: "CHILLER-01", big: v("CHILLER-01", "outlet_temp"), digits: 1, unit: "°C supply" },
    { id: "PUMP-01", big: v("PUMP-01", "flow_rate"), digits: 0, unit: "m³/h" },
    { id: "MOTOR-01", big: v("MOTOR-01", "speed_rpm"), digits: 0, unit: "rpm" },
  ].filter((n) => catalog[n.id]);

  return (
    <section className="plant" aria-label="Plant summary">
      <div className="card headline">
        <span className="eyebrow">Plant availability · last 7 days</span>
        <h1 className="big"><Animated value={biz.score} digits={1} /><small>%</small></h1>
        <div>
          {d != null && <span className={`delta ${Math.abs(d) < 0.05 ? "flat" : d > 0 ? "up" : "down"}`}>{d >= 0 ? "▲" : "▼"} {num(Math.abs(d), 1)} pp vs. the week before</span>}
        </div>
        <p role="status">{sentence(catalog, state, biz)}</p>
        <div className="strip">
          <div><div className="card-sub">Power now</div><div className="v"><Animated value={totalKw} digits={0} /> <small>kW</small></div></div>
          <div>
            <div className="card-sub">Shift {sh?.name ?? "—"}</div>
            <div className="v">{sh ? `${Math.floor(sh.left / 60)}h${String(sh.left % 60).padStart(2, "0")}` : "—"} <small>left</small></div>
            <div className="progress" aria-hidden="true"><span style={{ width: `${(sh?.progress ?? 0) * 100}%` }} /></div>
          </div>
          <div><div className="card-sub">High-risk alerts</div><div className={`v ${alerts ? "hot" : ""}`}>{alerts}</div></div>
        </div>
      </div>

      <div className="card schematic">
        <div className="card-head" style={{ marginBottom: 0 }}>
          <h2 className="card-title">Line 1</h2>
          <span className="card-sub" style={{ marginLeft: "auto" }}>Pick an asset to bring its card forward</span>
        </div>
        <div className="schem-wrap">
          <svg viewBox="0 0 760 270" aria-hidden="true">
            <defs><pattern id="schem-grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" className="schem-grid" /></pattern></defs>
            <rect width="760" height="270" fill="url(#schem-grid)" />
            {/* chilled water: supply chiller → pump, return underneath */}
            <path d="M224 135H298" className="pipe-bg" strokeWidth="10" strokeLinecap="round" />
            <path d="M224 135H298" className={`pipe ${running("PUMP-01") ? "" : "still"}`} strokeWidth="3" />
            <path d="M380 196V240H142V196" fill="none" className="pipe-bg" strokeWidth="10" strokeLinejoin="round" />
            <path d="M380 196V240H142V196" fill="none" className={`pipe ${running("PUMP-01") ? "" : "still"}`} strokeWidth="3" strokeLinejoin="round" />
            <text x="261" y="118" textAnchor="middle" className="schem-label">{num(v("CHILLER-01", "outlet_temp"), 1)} °C</text>
            <text x="261" y="262" textAnchor="middle" className="schem-label">return {num(v("CHILLER-01", "inlet_temp"), 1)} °C</text>
            {/* conveyor under the motor */}
            <rect x="540" y="214" width="180" height="22" rx="11" fill="none" className="pipe-bg" strokeWidth="3" />
            <path d="M552 225H708" className={`shaft ${running("MOTOR-01") ? "pipe" : ""}`} strokeWidth="2" style={{ stroke: "var(--accent)" }} />
            <text x="630" y="262" textAnchor="middle" className="schem-label">conveyor</text>
          </svg>
          <div className="nodes">
            {nodes.map((n) => {
              const st = state[n.id] ?? "no_data";
              return (
                <button key={n.id} type="button" className="node" aria-pressed={focus === n.id} onClick={() => onFocus(n.id)}
                        aria-label={`${n.id}, ${STATE_LABEL[st]}: show its card`}>
                  <span className="top"><span className="id">{n.id}</span><span className={`chip ${STATE_TONE[st]}`}>{STATE_LABEL[st]}</span></span>
                  <span className="role">{ASSET_ROLE[catalog[n.id].type]}</span>
                  <span className="v"><Animated value={n.big} digits={n.digits} /> <small>{n.unit}</small></span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
