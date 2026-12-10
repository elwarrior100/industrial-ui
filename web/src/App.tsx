import { useCallback, useEffect, useState } from "react";
import { api, type CatalogResponse } from "./lib/api";
import { useBusiness } from "./lib/business";
import { useLive } from "./lib/live";
import { useTheme } from "./lib/theme";
import { Hero } from "./components/Hero";
import { Logo, Moon, Sun } from "./components/Icons";
import { Operation } from "./views/Operation";
import { Management } from "./views/Management";

type View = "geral" | "operacao" | "gestao";
const VIEWS: [View, string, string][] = [["geral", "Visão geral", "1"], ["operacao", "Operação", "2"], ["gestao", "Gestão", "3"]];

export function App() {
  const { theme, toggle } = useTheme();
  const live = useLive();
  const biz = useBusiness();
  const [cat, setCat] = useState<CatalogResponse | null>(null);
  const [release, setRelease] = useState<string | null>(null);
  const [view, setView] = useState<View>(() => (location.hash.slice(1) as View) || "geral");
  const [kiosk, setKiosk] = useState(false);

  useEffect(() => { api.catalog().then(setCat); api.overview().then((o) => setRelease(o.release.release)); }, []);
  useEffect(() => { location.hash = view; }, [view]);

  // Modo sala de controlo: ecrã inteiro e as três vistas a rodar de 20 em 20 s.
  const toggleKiosk = useCallback(() => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.();
    setKiosk((k) => !k);
  }, []);
  useEffect(() => {
    if (!kiosk) return;
    const id = setInterval(() => setView((v) => VIEWS[(VIEWS.findIndex(([x]) => x === v) + 1) % VIEWS.length][0]), 20_000);
    return () => clearInterval(id);
  }, [kiosk]);

  // Atalhos: 1/2/3 vistas, T tema, F sala de controlo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.metaKey || e.ctrlKey) return;
      const v = VIEWS.find(([, , k]) => k === e.key);
      if (v) setView(v[0]);
      else if (e.key.toLowerCase() === "t") toggle();
      else if (e.key.toLowerCase() === "f") toggleKiosk();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [toggle, toggleKiosk]);

  const catalog = cat?.assets;
  return (
    <div className={`shell ${kiosk ? "kiosk" : ""}`}>
      <header className="topbar">
        <div className="brand"><div className="brand-mark"><Logo size={20} /></div>
          <div>Fábrica<small>Painel industrial</small></div></div>
        <nav className="tabs" role="tablist">
          {VIEWS.map(([id, label, key]) => (
            <button key={id} className="tab" role="tab" aria-selected={view === id} onClick={() => setView(id)}
                    title={`Atalho: ${key}`}>{label}</button>))}
        </nav>
        <div className="spacer" />
        <span className="chip" style={{ color: live.connected ? "var(--ok)" : "var(--idle)" }}>
          <span className={`dot ${live.connected ? "pulse" : ""}`} />{live.connected ? "Ao vivo" : "A ligar…"}
        </span>
        <button className={`icon-btn wide ${kiosk ? "on" : ""}`} onClick={toggleKiosk} title="Sala de controlo (F)">
          {kiosk ? "Sair" : "Sala de controlo"}
        </button>
        <button className="icon-btn" onClick={toggle} aria-label="Mudar tema" title="Tema (T)">
          {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </header>

      {cat && <Hero biz={biz} shifts={cat.shifts} last={live.last} state={live.state} />}

      {catalog && (
        <div key={view} className="view">
          {view === "geral" ? (
            <>
              <Operation catalog={catalog} {...live} theme={theme} compact />
              <Management catalog={catalog} theme={theme} biz={biz} compact />
            </>
          ) : view === "operacao" ? (
            <Operation catalog={catalog} {...live} theme={theme} />
          ) : (
            <Management catalog={catalog} theme={theme} biz={biz} />
          )}
        </div>
      )}

      <footer className="foot">
        <span>Release estável: <span className="mono">{release ?? "—"}</span></span>
        <span>Dados: gold (KPIs) · live TimescaleDB (operação) · ml.predictions (alertas)</span>
        <span className="spacer" />
        <span>Atalhos: 1 2 3 vistas · T tema · F sala de controlo</span>
      </footer>
    </div>
  );
}
