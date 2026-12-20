// API types and calls. All read-only.
// States come from the equipment `state` enum (modbus register-map.md); "no_data" = collection stopped.
export type State = "run" | "starting" | "standby" | "stopped" | "maintenance" | "fault" | "no_data";
export type Reading = { asset: string; tag: string; time: number; value: number | null };
export type Asset = { type: string; label: string; nominal_kw: number; tags: Record<string, { unit: string; typical: number }> };
export type Catalog = Record<string, Asset>;
export type Shift = { name: string; start: string };
export type CatalogResponse = { assets: Catalog; shifts: Shift[]; timezone: string };
// One row of gold.kpi_asset_shift: the shift ratios and the sums they are made of (for the ratio of the sums).
export type Kpi = {
  production_date: string; shift: string; asset_id: string; hours: number | null;
  run_s: number | null; fault_s: number | null; no_data_s: number | null;
  planned_with_data_s: number | null; run_planned_s: number | null; failures: number | null;
  energy_kwh: number | null; energy_s: number | null; volume_m3: number | null;
  useful_kwh: number | null; useful_basis_kwh: number | null;
  availability: number | null; kwh_per_m3: number | null; mtbf_h: number | null; coverage: number | null;
  efficiency: number | null; cop: number | null;
};
export type Prediction = { asset_id: string; hour_utc: string; task: string; score: number; threshold: number; alarm: boolean };
// Failure risk (api/app/risk.py): level relative to the T1 model alarm threshold, never a probability.
export type RiskLevel = "baixo" | "medio" | "alto" | "sem_dados" | "sem_modelo";
export type Risk = {
  level: RiskLevel; ratio: number | null; trend: "a_subir" | "estavel" | "a_descer" | null; alarms_24h: number;
  peak_ratio_24h: number | null; last_hour_utc: string | null; history: { hour_utc: string; ratio: number; alarm: boolean }[];
  forecast: { signal: string; current: number; predicted: number; delta: number; hour_utc: string } | null;
  model_version: string | null; provisional_data: boolean;
  /** The last fault of the 24 h (live `state`) and whether the model warned in the 6 h before (null: no predictions, unknown). */
  fault: { start: string; end: string | null;
           warning: { warned: true; first_alarm_hour_utc: string; lead_min: number } | { warned: false } | null } | null;
};
export type RiskResponse = { assets: Record<string, Risk>; generated_at: string; note: string };
export type LiveMessage = { live: Reading[]; state: Record<string, State>; alarm: Record<string, boolean> };
export type Overview = LiveMessage & { release: { release: string | null; day?: string | null } };

async function get<T>(path: string): Promise<T> {
  const r = await fetch(path);
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  return r.json() as Promise<T>;
}

export const api = {
  catalog: () => get<CatalogResponse>("/api/catalog"),
  overview: () => get<Overview>("/api/overview"),
  kpis: (days: number) => get<Kpi[]>(`/api/kpis?days=${days}`),
  predictions: () => get<Prediction[]>("/api/predictions"),
  risk: () => get<RiskResponse>("/api/risk"),
};
