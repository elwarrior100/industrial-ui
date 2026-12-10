const nf = (d: number) => new Intl.NumberFormat("pt-PT", { maximumFractionDigits: d, minimumFractionDigits: d });
export const num = (v: number | null | undefined, d = 1) => (v == null || Number.isNaN(v) ? "—" : nf(d).format(v));
export const pct = (v: number | null | undefined, d = 1) => (v == null ? "—" : nf(d).format(v * 100));
export const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" });
export const TAG_LABEL: Record<string, string> = {
  flow_rate: "Caudal", outlet_pressure: "Pressão saída", inlet_pressure: "Pressão entrada", power_kw: "Potência",
  vibration: "Vibração", speed_rpm: "Velocidade", torque: "Binário", temperature: "Temperatura",
  chw_flow: "Caudal água fria", inlet_temp: "Temp. entrada", outlet_temp: "Temp. saída",
};
export const STATE_LABEL = { run: "A trabalhar", stopped: "Parado", fault: "Avaria", no_data: "Sem dados" } as const;
