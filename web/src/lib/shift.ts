import type { Shift } from "./api";

/** Horas e minutos de agora no fuso do plano de turnos (o plano está em hora de Lisboa, não na do browser). */
function minutesIn(timeZone: string, now: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return get("hour") * 60 + get("minute");
}

/** O turno corrente, a fração já passada e o tempo que falta (turnos de 8 h, no fuso do plano). */
export function currentShift(plan: Shift[], now = new Date(), timeZone = "Europe/Lisbon") {
  const mins = minutesIn(timeZone, now);
  const starts = plan.map((s) => { const [h, m] = s.start.split(":").map(Number); return { ...s, at: h * 60 + m }; })
    .sort((a, b) => a.at - b.at);
  let cur = starts[starts.length - 1];
  for (const s of starts) if (mins >= s.at) cur = s;
  const i = starts.indexOf(cur), next = starts[(i + 1) % starts.length];
  const len = ((next.at - cur.at + 1440) % 1440) || 1440;
  const done = (mins - cur.at + 1440) % 1440;
  return { name: cur.name, progress: done / len, left: len - done, next: next.name };
}
