// Ícones em SVG inline: zero dependências, herdam a cor do texto.
type P = { size?: number };
const s = (size = 20) => ({ width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
  strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const });
export const Pump = ({ size }: P) => (<svg {...s(size)}><circle cx="9" cy="13" r="6" /><path d="M9 7V3h8v4M15 13h6M9 10v6M6 13h6" /></svg>);
export const Motor = ({ size }: P) => (<svg {...s(size)}><rect x="3" y="7" width="13" height="10" rx="2" /><path d="M16 12h5M7 7V4h5v3M6 11h7M6 14h7" /></svg>);
export const Snow = ({ size }: P) => (<svg {...s(size)}><path d="M12 2v20M4.9 6.5l14.2 11M19.1 6.5l-14.2 11M9 4l3 2 3-2M9 20l3-2 3 2" /></svg>);
export const Sun = ({ size }: P) => (<svg {...s(size)}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>);
export const Moon = ({ size }: P) => (<svg {...s(size)}><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>);
export const Logo = ({ size }: P) => (<svg {...s(size)} strokeWidth={2.4}><path d="M4 17l5-6 4 4 7-9" /></svg>);
export const assetIcon = (type: string) => (type === "pump" ? <Pump /> : type === "motor" ? <Motor /> : <Snow />);
