import { useEffect, useState } from "react";
import type { Reading, Shift, State } from "../lib/api";
import type { Business } from "../lib/business";
import { num } from "../lib/format";
import { currentShift } from "../lib/shift";
import { Animated } from "./Animated";
import { Ring } from "./Gauge";

/** A faixa de topo: nota da fábrica, turno corrente, potência total agora e alertas. Lê-se de longe. */
export function Hero({ biz, shifts, timezone, last, state }: { biz: Business; shifts: Shift[]; timezone: string; last: Record<string, Reading>; state: Record<string, State> }) {
  const [now, setNow] = useState(new Date());
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(id); }, []);
  const sh = shifts.length ? currentShift(shifts, now, timezone) : null;
  const totalKw = Object.values(last).filter((r) => r.tag === "power_kw").reduce((s, r) => s + (r.value ?? 0), 0);
  const running = Object.values(state).filter((s) => s === "run").length;
  const alarms = biz.preds.filter((p) => p.alarm).length;
  const d = biz.score != null && biz.prevScore != null ? biz.score - biz.prevScore : null;   // pontos percentuais
  return (
    <section className="hero" aria-label="Resumo da fábrica">
      <div className="hero-score">
        <Ring value={biz.score} />
        <div className="hero-score-text">
          <div className="hero-big"><Animated value={biz.score} digits={1} /><small>%</small></div>
          <div className="hero-label">disponibilidade · 7 dias (rácio das somas, como no BI)</div>
          {d != null && <div className={`delta ${d >= 0 ? "up" : "down"}`}>{d >= 0 ? "▲" : "▼"} {num(Math.abs(d), 1)} pp</div>}
        </div>
      </div>
      <div className="hero-cell">
        <div className="hero-label">Turno</div>
        <div className="hero-mid">{sh ? `Turno ${sh.name}` : "—"}</div>
        <div className="bar"><span style={{ width: `${(sh?.progress ?? 0) * 100}%` }} /></div>
        <div className="hero-foot">{sh ? `faltam ${Math.floor(sh.left / 60)} h ${sh.left % 60} min · depois ${sh.next}` : ""}</div>
      </div>
      <div className="hero-cell">
        <div className="hero-label">Potência agora</div>
        <div className="hero-mid"><Animated value={totalKw} digits={1} /><small> kW</small></div>
        <div className="hero-foot">{running} de {Object.keys(state).length || "—"} ativos a trabalhar</div>
      </div>
      <div className={`hero-cell ${alarms ? "hot" : ""}`}>
        <div className="hero-label">Alertas do modelo · 24 h</div>
        <div className="hero-mid">{alarms}</div>
        <div className="hero-foot">{alarms ? "ver na Gestão" : "tudo normal"}</div>
      </div>
      <div className="hero-cell clock">
        <div className="hero-mid mono" aria-hidden="true">{now.toLocaleTimeString("pt-PT", { timeZone: timezone })}</div>
        <div className="hero-foot">{now.toLocaleDateString("pt-PT", { weekday: "long", day: "numeric", month: "long", timeZone: timezone })}</div>
      </div>
    </section>
  );
}
