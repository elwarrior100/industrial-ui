// Number and time formatting, and the English names of signals, states and assets.
// en-GB: decimal point, 24-hour clock. Times are shown in the plant's zone (Lisbon), not the browser's.
export const TZ = "Europe/Lisbon";
const nf = (d: number) => new Intl.NumberFormat("en-GB", { maximumFractionDigits: d, minimumFractionDigits: d });
export const num = (v: number | null | undefined, d = 1) => (v == null || Number.isNaN(v) ? "—" : nf(d).format(v));
export const pct = (v: number | null | undefined, d = 1) => (v == null ? "—" : nf(d).format(v * 100));
export const hhmm = (t: string | number | Date) =>
  new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
export const hhmmss = (t: string | number | Date) => new Date(t).toLocaleTimeString("en-GB", { timeZone: TZ });

// Simulator signal names (modbus register-map.md).
export const TAG_LABEL: Record<string, string> = {
  flow_rate: "Flow", outlet_pressure: "Outlet pressure", inlet_pressure: "Inlet pressure", power_kw: "Power",
  vibration_rms: "Vibration", bearing_temp: "Bearing temp.", motor_current: "Current",
  speed_rpm: "Speed", torque: "Torque", winding_temp: "Winding temp.", current: "Current",
  chw_flow: "Chilled-water flow", inlet_temp: "Inlet temp.", outlet_temp: "Outlet temp.", ambient_temp: "Ambient temp.",
};
export const STATE_LABEL = {
  run: "Running", starting: "Starting", standby: "Standby", stopped: "Stopped", maintenance: "Maintenance",
  fault: "Fault", no_data: "No data",
} as const;
// The API names assets in Portuguese (the same catalogue feeds Superset and Grafana); the page names them by type.
export const ASSET_LABEL: Record<string, string> = { pump: "Chilled-water pump", motor: "Conveyor motor", chiller: "Chiller" };
export const ASSET_ROLE: Record<string, string> = { pump: "Moves the chilled water", motor: "Drives the conveyor", chiller: "Cools the water" };
