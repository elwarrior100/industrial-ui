import type { Prediction } from "../lib/api";
import { num } from "../lib/format";

/** Risco de avaria (score do T1) por ativo e hora (24 h), em quadrados: um padrão vê-se logo. Feito em CSS, sem gráficos.
 *  Para um leitor de ecrã: um resumo por ativo (os quadrados são decorativos). */
export function Heatmap({ preds, assets }: { preds: Prediction[]; assets: string[] }) {
  const hours = [...new Set(preds.map((p) => p.hour_utc))].sort().slice(-24);
  const at = new Map(preds.map((p) => [`${p.asset_id}|${p.hour_utc}`, p]));
  const summary = assets.map((a) => {
    const mine = preds.filter((p) => p.asset_id === a);
    const top = mine.reduce<Prediction | null>((m, p) => (m == null || p.score > m.score ? p : m), null);
    const n = mine.filter((p) => p.alarm).length;
    return `${a}: ${n} ${n === 1 ? "alerta" : "alertas"}${top ? `, score máximo ${num(top.score, 2)} às ${new Date(top.hour_utc).getHours()}h` : ", sem previsões"}`;
  }).join("; ");
  return (
    <>
      <p className="sr-only">{summary}</p>
      <div className="heat" aria-hidden="true" style={{ gridTemplateColumns: `90px repeat(${Math.max(hours.length, 1)}, 1fr)` }}>
        {assets.map((a) => (
          <div className="heat-row" key={a} style={{ display: "contents" }}>
            <div className="heat-label mono">{a}</div>
            {hours.map((h) => {
              const p = at.get(`${a}|${h}`);
              const k = p ? Math.min(1, p.score / (p.threshold * 1.4)) : 0;
              return <div key={h} className={`heat-cell ${p?.alarm ? "alarm" : ""}`}
                          style={{ ["--k" as string]: k }} title={p ? `${a} ${new Date(h).getHours()}h · score ${num(p.score, 2)}` : "sem previsão"} />;
            })}
          </div>
        ))}
        <div />
        {hours.map((h, i) => <div key={h} className="heat-hour">{i % 3 === 0 ? `${new Date(h).getHours()}h` : ""}</div>)}
      </div>
    </>
  );
}
