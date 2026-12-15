import type { Catalog } from "../lib/api";
import type { Business } from "../lib/business";
import { RiskCard } from "./RiskCard";

/** "Risco de avaria": um cartão por ativo, a partir das previsões de hora a hora do ML (T1 e T2). */
export function RiskSection({ catalog, biz, theme }: { catalog: Catalog; biz: Business; theme: string }) {
  if (!biz.risk) return null;
  return (
    <>
      <div className="section-title">
        <h2>Risco de avaria</h2>
        <span>modelo do ML, de hora a hora · nível face ao limiar do alarme, não é uma probabilidade · em validação ao vivo até janeiro</span>
      </div>
      <div className="grid cols-3">
        {Object.keys(catalog).map((id) => (
          <RiskCard key={id} id={id} label={catalog[id].label} risk={biz.risk!.assets[id]} theme={theme} />
        ))}
      </div>
    </>
  );
}
