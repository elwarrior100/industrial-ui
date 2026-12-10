// Tipos e chamadas à API. Tudo só de leitura.
export type State = "run" | "stopped" | "fault" | "no_data";
export type Reading = { asset: string; tag: string; time: number; value: number | null };
export type Asset = { type: string; label: string; nominal_kw: number; tags: Record<string, { unit: string; typical: number }> };
export type Catalog = Record<string, Asset>;
export type Shift = { name: string; start: string };
export type CatalogResponse = { assets: Catalog; shifts: Shift[] };
export type Kpi = {
  production_date: string; shift: string; asset_id: string; availability: number | null;
  energy_kwh: number | null; volume_m3: number | null; kwh_per_m3: number | null; failures: number | null;
  mtbf_h: number | null; coverage: number | null; efficiency: number | null; cop: number | null;
};
export type Prediction = { asset_id: string; hour_utc: string; task: string; score: number; threshold: number; alarm: boolean };
export type Overview = { state: Record<string, State>; live: Reading[]; release: { release: string | null; frozen?: boolean } };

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
};
