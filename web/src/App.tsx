import { useCallback, useEffect, useState } from "react";
import { api, type CatalogResponse } from "./lib/api";
import { useBusiness } from "./lib/business";
import { useLive } from "./lib/live";
import { useTheme } from "./lib/theme";
import { Hero } from "./components/Hero";
import { Logo, Moon, Sun } from "./components/Icons";
import { Operation } from "./views/Operation";
import { Management } from "./views/Management";
import { RiskSection } from "./components/RiskSection";

type View = "geral" | "operacao" | "gestao";
const VIEWS: [View, string, string][] = [["geral", "Visão geral", "1"], ["operacao", "Operação", "2"], ["gestao", "Gestão", "3"]];
const isView = (v: string): v is View => VIEWS.some(([id]) => id === v);

export function App() {
  const { theme, toggle } = useTheme();
  const live = useLive();
  const biz = useBusiness();
  const [cat, setCat] = useState<CatalogResponse | null>(null);
  const [catError, setCatError] = useState<string | null>(null);
  const [release, setRelease] = useState<string | null>(null);
  const [view, setView] = useState<View>(() => { const h = location.hash.slice(1); return isView(h) ? h : "geral"; });
  const [kiosk, setKiosk] = useState(false);

  // O catálogo é o esqueleto da página: sem ele não há nada a mostrar, por isso tenta de novo de 5 em 5 s.
  useEffect(() => {
    let stop = false, timer = 0;
    const load = () => api.catalog().then((c) => { if (!stop) { setCat(c); setCatError(null); } })
      .catch((e: Error) => { if (!stop) { setCatError(e.message); timer = window.setTimeout(load, 5_000); } });
    load();
    api.overview().then((o) => setRelease(o.release.release)).catch(() => setRelease(null));
    return () => { stop = true; clearTimeout(timer); };
  }, []);
  useEffect(() => { history.replaceState(null, "", `#${view}`); }, [view]);

  // Modo sala de controlo: ecrã inteiro e as três vistas a rodar de 20 em 20 s. Sair do ecrã inteiro (Esc) sai do modo.
  const toggleKiosk = useCallback(() => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.();
    setKiosk((k) => !k);
  }, []);
  useEffect(() => {
    const onFs = () => { if (!document.fullscreenElement) setKiosk(false); };
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);
  useEffect(() => {
    if (!kiosk) return;
    const id = setInterval(() => setView((v) => VIEWS[(VIEWS.findIndex(([x]) => x === v) + 1) % VIEWS.length][0]), 20_000);
    return () => clearInterval(id);
  }, [kiosk]);

  // Atalhos de uma tecla: 1/2/3 vistas, T tema, F sala de controlo. Nunca com modificadores nem a escrever num campo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || t?.isContentEditable || t instanceof HTMLInputElement
          || t instanceof HTMLSelectElement || t instanceof HTMLTextAreaElement) return;
      const v = VIEWS.find(([, , k]) => k === e.key);
      if (v) setView(v[0]);
      else if (e.key.toLowerCase() === "t") toggle();
      else if (e.key.toLowerCase() === "f") toggleKiosk();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [toggle, toggleKiosk]);

  // Setas entre separadores (o padrão "tabs" da WAI-ARIA)
  const onTabKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const i = VIEWS.findIndex(([x]) => x === view), n = VIEWS.length;
    const next = VIEWS[(i + (e.key === "ArrowRight" ? 1 : n - 1)) % n][0];
    setView(next);
    document.getElementById(`tab-${next}`)?.focus();
  };

  const catalog = cat?.assets;
  const status = live.connected ? "Ao vivo" : live.error ? `Sem ligação: ${live.error}` : "A ligar…";
  return (
    <div className={`shell ${kiosk ? "kiosk" : ""}`}>
      <a className="skip" href="#conteudo">Saltar para o conteúdo</a>
      <header className="topbar">
        <div className="brand"><div className="brand-mark" aria-hidden="true"><Logo size={20} /></div>
          <div>Fábrica<small>Painel industrial</small></div></div>
        <nav className="tabs" role="tablist" aria-label="Vistas" onKeyDown={onTabKey}>
          {VIEWS.map(([id, label, key]) => (
            <button key={id} id={`tab-${id}`} className="tab" role="tab" aria-selected={view === id} aria-controls="conteudo"
                    tabIndex={view === id ? 0 : -1} onClick={() => setView(id)} title={`Atalho: ${key}`}>{label}</button>))}
        </nav>
        <div className="spacer" />
        <span className="chip" role="status" aria-live="polite" style={{ color: live.connected ? "var(--ok)" : live.error ? "var(--bad)" : "var(--idle)" }}>
          <span className={`dot ${live.connected ? "pulse" : ""}`} aria-hidden="true" />{status}
        </span>
        <button className={`icon-btn wide ${kiosk ? "on" : ""}`} onClick={toggleKiosk} aria-pressed={kiosk} title="Sala de controlo (F)">
          {kiosk ? "Sair" : "Sala de controlo"}
        </button>
        <button className="icon-btn" onClick={toggle} aria-label={theme === "dark" ? "Mudar para tema claro" : "Mudar para tema escuro"} title="Tema (T)">
          {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </header>

      {catError && !cat && <div className="card empty" role="alert">Não consegui falar com a API ({catError}). A tentar de novo…</div>}

      {cat && <Hero biz={biz} shifts={cat.shifts} timezone={cat.timezone} last={live.last} state={live.state} />}

      {catalog && (
        <main id="conteudo" key={view} className="view" role="tabpanel" aria-labelledby={`tab-${view}`} tabIndex={-1}>
          {view === "geral" ? (
            <>
              <Operation catalog={catalog} {...live} theme={theme} compact />
              <RiskSection catalog={catalog} biz={biz} theme={theme} />
              <Management catalog={catalog} theme={theme} biz={biz} compact />
            </>
          ) : view === "operacao" ? (
            <>
              <Operation catalog={catalog} {...live} theme={theme} />
              <RiskSection catalog={catalog} biz={biz} theme={theme} />
            </>
          ) : (
            <Management catalog={catalog} theme={theme} biz={biz} />
          )}
        </main>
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
