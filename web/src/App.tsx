import { useEffect, useState } from "react";
import { api, type Catalog } from "./lib/api";
import { useLive } from "./lib/live";
import { useTheme } from "./lib/theme";
import { Logo, Moon, Sun } from "./components/Icons";
import { Operation } from "./views/Operation";
import { Management } from "./views/Management";

type View = "geral" | "operacao" | "gestao";
const VIEWS: [View, string][] = [["geral", "Visão geral"], ["operacao", "Operação"], ["gestao", "Gestão"]];

export function App() {
  const { theme, toggle } = useTheme();
  const live = useLive();
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [release, setRelease] = useState<string | null>(null);
  const [view, setView] = useState<View>(() => (location.hash.slice(1) as View) || "geral");

  useEffect(() => { api.catalog().then(setCatalog); api.overview().then((o) => setRelease(o.release.release)); }, []);
  useEffect(() => { location.hash = view; }, [view]);

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand"><div className="brand-mark"><Logo size={20} /></div>
          <div>Fábrica<small>Painel industrial</small></div></div>
        <nav className="tabs" role="tablist">
          {VIEWS.map(([id, label]) => (
            <button key={id} className="tab" role="tab" aria-selected={view === id} onClick={() => setView(id)}>{label}</button>))}
        </nav>
        <div className="spacer" />
        <span className="chip" style={{ color: live.connected ? "var(--ok)" : "var(--idle)" }}>
          <span className={`dot ${live.connected ? "pulse" : ""}`} />{live.connected ? "Ao vivo" : "A ligar…"}
        </span>
        <button className="icon-btn" onClick={toggle} aria-label="Mudar tema" title={theme === "dark" ? "Tema claro" : "Tema escuro"}>
          {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </header>

      {catalog && (view === "geral" ? (
        <>
          <Operation catalog={catalog} {...live} theme={theme} compact />
          <Management catalog={catalog} theme={theme} />
        </>
      ) : view === "operacao" ? (
        <Operation catalog={catalog} {...live} theme={theme} />
      ) : (
        <Management catalog={catalog} theme={theme} />
      ))}

      <footer className="foot">
        <span>Release estável: <span className="mono">{release ?? "—"}</span></span>
        <span>Dados: gold (KPIs) · live TimescaleDB (operação) · ml.predictions (alertas)</span>
      </footer>
    </div>
  );
}
