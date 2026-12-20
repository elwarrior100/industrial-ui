import type { Catalog } from "../lib/api";
import type { Business } from "../lib/business";
import { ASSET_LABEL } from "../lib/format";
import { RiskCard } from "./RiskCard";

/** "Failure risk": one card per asset, from the ML's hourly predictions (T1 and T2). */
export function RiskSection({ catalog, biz, theme }: { catalog: Catalog; biz: Business; theme: string }) {
  if (!biz.risk) return null;
  return (
    <>
      <div className="section-title">
        <h2>Failure risk · next 6 h</h2>
        <span>hourly ML model · level against the alarm threshold, not a probability · validated live until January</span>
      </div>
      <div className="grid cols-3">
        {Object.keys(catalog).map((id) => (
          <RiskCard key={id} id={id} label={ASSET_LABEL[catalog[id].type] ?? catalog[id].label} risk={biz.risk!.assets[id]} theme={theme} />
        ))}
      </div>
    </>
  );
}
