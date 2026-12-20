import type { Risk, RiskLevel } from "../lib/api";
import { Chart } from "../lib/chart";
import { hhmm, num, TAG_LABEL } from "../lib/format";
import { css } from "../lib/theme";

export const LEVEL_LABEL: Record<RiskLevel, string> = {
  baixo: "Low", medio: "Medium", alto: "High", sem_dados: "No forecast", sem_modelo: "No model",
};
const LEVEL_TONE: Record<RiskLevel, string> = {
  baixo: "--ok", medio: "--warn", alto: "--bad", sem_dados: "--idle", sem_modelo: "--idle",
};
const TREND = { a_subir: ["↗", "rising"], estavel: ["→", "steady"], a_descer: ["↘", "falling"] } as const;
const SEGMENTS = 5;
const duration = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")} min` : `${min} min`);

/** Why there is no forecast: ml_hourly does not predict while the asset is in fault (modbus ADR-027). */
function noForecastReason(fault: Risk["fault"]): string {
  if (fault && !fault.end) return `in fault since ${hhmm(fault.start)}: no forecast while it lasts`;
  if (fault) return `fault from ${hhmm(fault.start)} to ${hhmm(fault.end!)}: the forecast returns after a full hour running`;
  return "stopped, or the model did not run";
}

/** Did the model warn about the last fault? Lead time counts from when the prediction exists (end of the predicted hour). */
function warningText(fault: NonNullable<Risk["fault"]>): { text: string; tone: string } | null {
  const w = fault.warning;
  if (!w) return null;
  if (!w.warned) return { text: `The model did not warn about the ${hhmm(fault.start)} fault.`, tone: "warn" };
  return { text: `The model warned ${duration(w.lead_min)} ahead: alarm from the ${hhmm(w.first_alarm_hour_utc)} hour, fault at ${hhmm(fault.start)}.`, tone: "ok" };
}
/** How many of the 5 segments to light: the alarm threshold (ratio 1) is the 4th, so crossing it shows. */
const lit = (ratio: number | null) => (ratio == null ? 0 : Math.max(1, Math.min(SEGMENTS, Math.ceil(ratio * 4))));
const toneOf = (ratio: number) => (ratio >= 1 ? "--bad" : ratio >= 0.5 ? "--warn" : "--ok");

export function LevelPill({ level }: { level: RiskLevel }) {
  return <span className={`risk-pill ${level}`}><span className="dot" aria-hidden="true" />{LEVEL_LABEL[level]}</span>;
}

/** One asset's failure risk: the level now (against the T1 model's alarm threshold), the trend, the last 24 h hour
 *  by hour and the temperature forecast for the next hour (T2). */
export function RiskCard({ id, label, risk, theme }: { id: string; label: string; risk?: Risk; theme: string }) {
  if (!risk) return null;
  const { level, ratio, trend, history, forecast } = risk;
  const tone = `var(${LEVEL_TONE[level]})`;
  const n = lit(ratio);
  const t = trend ? TREND[trend] : null;
  const summary = level === "sem_modelo" ? "no failure model"
    : level === "sem_dados" ? `no recent forecast: ${noForecastReason(risk.fault)}`
    : `${LEVEL_LABEL[level].toLowerCase()} risk, ${num(ratio, 2)} times the alarm threshold${t ? `, ${t[1]}` : ""}`;
  return (
    <section className={`card risk-card r-${level}`} style={{ ["--tone" as string]: tone }} aria-label={`Failure risk of ${label}: ${summary}`}>
      <div className="card-head">
        <div>
          <h3 className="mono" style={{ fontSize: 17 }}>{id}</h3>
          <div className="card-sub">{label}</div>
        </div>
        <LevelPill level={level} />
      </div>

      {level === "sem_modelo" ? (
        <div className="empty">No failure model for this asset yet: the Phase 8 ML covers the pump and the motor.</div>
      ) : (
        <>
          <div className="risk-now">
            <div className="risk-meter" aria-hidden="true">
              {Array.from({ length: SEGMENTS }, (_, i) => (
                <span key={i} className={i < n ? "on" : ""} style={i < n ? { background: tone } : undefined} />
              ))}
              <i className="risk-limit" title="alarm threshold" />
            </div>
            <div className="risk-figures">
              <div className="risk-ratio">{ratio == null ? "—" : <>{num(ratio, 2)}<small>× threshold</small></>}</div>
              <div className="card-sub">
                {t ? <span className={`risk-trend ${trend}`}>{t[0]} {t[1]}</span> : level === "sem_dados" ? noForecastReason(risk.fault) : "—"}
              </div>
            </div>
          </div>

          <Chart height={86} deps={[history, theme]} label={`Risk of ${id} hour by hour over the last 24 h; peak ${num(risk.peak_ratio_24h, 2)} times the threshold`} option={{
            animation: false, grid: { left: 0, right: 40, top: 8, bottom: 0 },   // right: the "alarm" label sits outside the bars
            xAxis: { type: "category", show: false, data: history.map((h) => h.hour_utc) },
            yAxis: { type: "value", show: false, min: 0, max: (v: { max: number }) => Math.max(1.3, v.max * 1.1) },
            tooltip: { trigger: "axis", backgroundColor: css("--surface-2"), borderColor: css("--border"), textStyle: { color: css("--text") },
              formatter: (p: { name: string; value: number }[]) => `${hhmm(p[0].name)} · ${num(p[0].value, 2)}× threshold${p[0].value >= 1 ? " · alarm" : ""}` },
            series: [{ type: "bar", barWidth: "70%",
              data: history.map((h) => ({ value: h.ratio, itemStyle: { color: css(toneOf(h.ratio)), borderRadius: [3, 3, 0, 0], opacity: 0.85 } })),
              markLine: { symbol: "none", silent: true, label: { formatter: "alarm", color: css("--muted"), fontSize: 10, position: "end" },
                lineStyle: { color: css("--bad"), type: "dashed", width: 1 }, data: [{ yAxis: 1 }] } }],
          }} />

          <div className="risk-foot">
            {forecast ? (
              <span>
                {TAG_LABEL[forecast.signal] ?? forecast.signal}: {num(forecast.current, 1)} → <b className={forecast.delta > 1.5 ? "warn" : ""}>{num(forecast.predicted, 1)} °C</b>
                <span className="card-sub"> next hour</span>
              </span>
            ) : <span className="card-sub">no temperature forecast</span>}
            <span className="card-sub" title="hours the model was above its threshold (not equipment alarms)">
              {risk.alarms_24h} h in model alarm (24 h)
            </span>
          </div>
          {risk.fault && (() => {
            const w = warningText(risk.fault);
            return w && <div className={`risk-warned ${w.tone}`}>{w.text}</div>;
          })()}
          {risk.provisional_data && <div className="card-sub risk-note">on provisional data (today's gold is not published yet)</div>}
        </>
      )}
    </section>
  );
}
