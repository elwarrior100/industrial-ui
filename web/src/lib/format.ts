const nf = (d: number) => new Intl.NumberFormat("pt-PT", { maximumFractionDigits: d, minimumFractionDigits: d });
export const num = (v: number | null | undefined, d = 1) => (v == null || Number.isNaN(v) ? "—" : nf(d).format(v));
export const pct = (v: number | null | undefined, d = 1) => (v == null ? "—" : nf(d).format(v * 100));
export const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" });
// Os nomes dos sinais do simulador (register-map.md do modbus) em português.
export const TAG_LABEL: Record<string, string> = {
  flow_rate: "Caudal", outlet_pressure: "Pressão saída", inlet_pressure: "Pressão aspiração", power_kw: "Potência",
  vibration_rms: "Vibração", bearing_temp: "Temp. rolamento", motor_current: "Corrente",
  speed_rpm: "Velocidade", torque: "Binário", winding_temp: "Temp. enrolamento", current: "Corrente",
  chw_flow: "Caudal água gelada", inlet_temp: "Temp. entrada", outlet_temp: "Temp. saída", ambient_temp: "Temp. ambiente",
};
export const STATE_LABEL = {
  run: "A trabalhar", starting: "A arrancar", standby: "Em espera", stopped: "Parado", maintenance: "Manutenção",
  fault: "Avaria", no_data: "Sem dados",
} as const;
