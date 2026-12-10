/** Meio anel (SVG) com a carga atual face à potência de referência. Cor do verde ao âmbar ao vermelho. */
export function Gauge({ ratio, color, label }: { ratio: number | null; color: string; label: string }) {
  const r = 46, c = Math.PI * r, k = Math.max(0, Math.min(1, ratio ?? 0));
  const tone = k > 0.92 ? "var(--bad)" : k > 0.8 ? "var(--warn)" : color;
  const text = ratio == null ? "sem dados" : `${Math.round(ratio * 100)}%`;
  return (
    <svg viewBox="0 0 120 70" className="gauge" role="img" aria-label={`${label}: carga ${text}`}>
      <defs>
        <linearGradient id={`g-${label}`} x1="0" x2="1"><stop offset="0" stopColor={tone} stopOpacity=".55" /><stop offset="1" stopColor={tone} /></linearGradient>
      </defs>
      <path d="M14 62 A46 46 0 0 1 106 62" className="gauge-track" />
      <path d="M14 62 A46 46 0 0 1 106 62" stroke={`url(#g-${label})`} className="gauge-bar"
            strokeDasharray={`${c * k} ${c}`} style={{ filter: `drop-shadow(0 0 6px ${tone})` }} />
      <text x="60" y="55" textAnchor="middle" className="gauge-text" aria-hidden="true">{ratio == null ? "—" : `${Math.round(k * 100)}%`}</text>
      <text x="60" y="68" textAnchor="middle" className="gauge-sub" aria-hidden="true">carga</text>
    </svg>
  );
}

/** Anel completo para a disponibilidade da fábrica (0–100). */
export function Ring({ value, size = 132 }: { value: number | null; size?: number }) {
  const r = 52, c = 2 * Math.PI * r, k = Math.max(0, Math.min(1, (value ?? 0) / 100));
  const tone = value == null ? "var(--idle)" : value >= 90 ? "var(--ok)" : value >= 75 ? "var(--warn)" : "var(--bad)";
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" className="ring" aria-hidden="true">
      <circle cx="60" cy="60" r={r} className="ring-track" />
      <circle cx="60" cy="60" r={r} className="ring-bar" stroke={tone} strokeDasharray={`${c * k} ${c}`}
              transform="rotate(-90 60 60)" style={{ filter: `drop-shadow(0 0 10px ${tone})` }} />
    </svg>
  );
}
