import type { Risk, RiskLevel } from "../lib/api";
import { Chart } from "../lib/chart";
import { hhmm, num, TAG_LABEL } from "../lib/format";
import { css } from "../lib/theme";

export const LEVEL_LABEL: Record<RiskLevel, string> = {
  baixo: "Baixo", medio: "Médio", alto: "Alto", sem_dados: "Sem previsão", sem_modelo: "Sem modelo",
};
const LEVEL_TONE: Record<RiskLevel, string> = {
  baixo: "--ok", medio: "--warn", alto: "--bad", sem_dados: "--idle", sem_modelo: "--idle",
};
const TREND = { a_subir: ["↗", "a subir"], estavel: ["→", "estável"], a_descer: ["↘", "a descer"] } as const;
const SEGMENTS = 5;
/** Quantos dos 5 segmentos acender: o limiar do alarme (ratio 1) é o 4.º, para se ver quando o passa. */
const lit = (ratio: number | null) => (ratio == null ? 0 : Math.max(1, Math.min(SEGMENTS, Math.ceil(ratio * 4))));
const toneOf = (ratio: number) => (ratio >= 1 ? "--bad" : ratio >= 0.5 ? "--warn" : "--ok");

export function LevelPill({ level }: { level: RiskLevel }) {
  return <span className={`risk-pill ${level}`}><span className="dot" aria-hidden="true" />{LEVEL_LABEL[level]}</span>;
}

/** O risco de avaria de um ativo: o nível agora (relativo ao limiar do alarme do modelo T1), a tendência, as últimas
 *  24 h hora a hora e a temperatura prevista para a próxima hora (T2). */
export function RiskCard({ id, label, risk, theme }: { id: string; label: string; risk?: Risk; theme: string }) {
  if (!risk) return null;
  const { level, ratio, trend, history, forecast } = risk;
  const tone = `var(${LEVEL_TONE[level]})`;
  const n = lit(ratio);
  const t = trend ? TREND[trend] : null;
  const summary = level === "sem_modelo" ? "sem modelo de avaria"
    : level === "sem_dados" ? "sem previsão recente"
    : `risco ${LEVEL_LABEL[level].toLowerCase()}, ${num(ratio, 2)} vezes o limiar do alarme${t ? `, ${t[1]}` : ""}`;
  return (
    <section className={`card risk-card r-${level}`} style={{ ["--tone" as string]: tone }} aria-label={`Risco de avaria de ${label}: ${summary}`}>
      <div className="card-head">
        <div>
          <h3 className="card-title">{label}</h3>
          <div className="card-sub mono">{id}</div>
        </div>
        <LevelPill level={level} />
      </div>

      {level === "sem_modelo" ? (
        <div className="empty">Ainda não há modelo de avaria para este ativo: o ML da Fase 8 cobre a bomba e o motor.</div>
      ) : (
        <>
          <div className="risk-now">
            <div className="risk-meter" aria-hidden="true">
              {Array.from({ length: SEGMENTS }, (_, i) => (
                <span key={i} className={i < n ? "on" : ""} style={i < n ? { background: tone, boxShadow: `0 0 12px ${tone}` } : undefined} />
              ))}
              <i className="risk-limit" title="limiar do alarme" />
            </div>
            <div className="risk-figures">
              <div className="risk-ratio">{ratio == null ? "—" : <>{num(ratio, 2)}<small>× limiar</small></>}</div>
              <div className="card-sub">
                {t ? <span className={`risk-trend ${trend}`}>{t[0]} {t[1]}</span> : level === "sem_dados" ? "parado, em falha ou o modelo não correu" : "—"}
              </div>
            </div>
          </div>

          <Chart height={86} deps={[history, theme]} label={`Risco de ${id} hora a hora nas últimas 24 h; pico ${num(risk.peak_ratio_24h, 2)} vezes o limiar`} option={{
            animation: false, grid: { left: 0, right: 0, top: 8, bottom: 0 },
            xAxis: { type: "category", show: false, data: history.map((h) => h.hour_utc) },
            yAxis: { type: "value", show: false, min: 0, max: (v: { max: number }) => Math.max(1.3, v.max * 1.1) },
            tooltip: { trigger: "axis", backgroundColor: css("--surface-solid"), borderColor: css("--border"), textStyle: { color: css("--text") },
              formatter: (p: { name: string; value: number }[]) => `${hhmm(p[0].name)} · ${num(p[0].value, 2)}× o limiar${p[0].value >= 1 ? " · alarme" : ""}` },
            series: [{ type: "bar", barWidth: "70%",
              data: history.map((h) => ({ value: h.ratio, itemStyle: { color: css(toneOf(h.ratio)), borderRadius: [3, 3, 0, 0], opacity: 0.85 } })),
              markLine: { symbol: "none", silent: true, label: { formatter: "alarme", color: css("--muted"), fontSize: 10, position: "insideEndTop" },
                lineStyle: { color: css("--bad"), type: "dashed", width: 1 }, data: [{ yAxis: 1 }] } }],
          }} />

          <div className="risk-foot">
            {forecast ? (
              <span>
                {TAG_LABEL[forecast.signal] ?? forecast.signal}: {num(forecast.current, 1)} → <b className={forecast.delta > 1.5 ? "warn" : ""}>{num(forecast.predicted, 1)} °C</b>
                <span className="card-sub"> na próxima hora</span>
              </span>
            ) : <span className="card-sub">sem previsão de temperatura</span>}
            <span className="card-sub">{risk.alarms_24h} alarme{risk.alarms_24h === 1 ? "" : "s"} em 24 h</span>
          </div>
          {risk.provisional_data && <div className="card-sub risk-note">com dados provisórios (o gold do dia ainda não foi publicado)</div>}
        </>
      )}
    </section>
  );
}
