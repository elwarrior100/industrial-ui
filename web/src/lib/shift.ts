import type { Shift } from "./api";

/** O turno corrente, a fração já passada e o tempo que falta (turnos de 8 h, hora local). */
export function currentShift(plan: Shift[], now = new Date()) {
  const mins = now.getHours() * 60 + now.getMinutes();
  const starts = plan.map((s) => { const [h, m] = s.start.split(":").map(Number); return { ...s, at: h * 60 + m }; })
    .sort((a, b) => a.at - b.at);
  let cur = starts[starts.length - 1];
  for (const s of starts) if (mins >= s.at) cur = s;
  const i = starts.indexOf(cur), next = starts[(i + 1) % starts.length];
  const len = ((next.at - cur.at + 1440) % 1440) || 1440;
  const done = (mins - cur.at + 1440) % 1440;
  return { name: cur.name, progress: done / len, left: len - done, next: next.name };
}
