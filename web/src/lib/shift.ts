import type { Shift } from "./api";

/** Hours and minutes now in the shift plan's zone (the plan is in Lisbon time, not the browser's). */
function minutesIn(timeZone: string, now: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return get("hour") * 60 + get("minute");
}

/** The current shift, the share already gone and the time left (8 h shifts, in the plan's zone). */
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
