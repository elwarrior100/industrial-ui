import type { Prediction } from "../lib/api";
import { num } from "../lib/format";

/** Score de anomalia por ativo e hora (24 h), em quadrados: um padrão vê-se logo. Feito em CSS, sem gráficos. */
export function Heatmap({ preds, assets }: { preds: Prediction[]; assets: string[] }) {
  const hours = [...new Set(preds.map((p) => p.hour_utc))].sort().slice(-24);
  const at = new Map(preds.map((p) => [`${p.asset_id}|${p.hour_utc}`, p]));
  return (
    <div className="heat" style={{ gridTemplateColumns: `90px repeat(${Math.max(hours.length, 1)}, 1fr)` }}>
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
  );
}
