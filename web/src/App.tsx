import { useCallback, useEffect, useState } from "react";
import { api, type CatalogResponse } from "./lib/api";
import { useBusiness } from "./lib/business";
import { useLive } from "./lib/live";
import { useTheme } from "./lib/theme";
import { hhmmss, num } from "./lib/format";
import { currentShift } from "./lib/shift";
import { Hero } from "./components/Hero";
import { Logo, Moon, Sun } from "./components/Icons";
import { Operation } from "./views/Operation";
import { Management } from "./views/Management";
import { RiskSection } from "./components/RiskSection";

type View = "overview" | "operations" | "management";
const VIEWS: [View, string, string][] = [["overview", "Overview", "1"], ["operations", "Operations", "2"], ["management", "Management", "3"]];
const isView = (v: string): v is View => VIEWS.some(([id]) => id === v);

export function App() {
  const { theme, toggle } = useTheme();
  const live = useLive();
  const biz = useBusiness();
  const [cat, setCat] = useState<CatalogResponse | null>(null);
  const [catError, setCatError] = useState<string | null>(null);
  const [release, setRelease] = useState<string | null>(null);
  const [view, setView] = useState<View>(() => { const h = location.hash.slice(1); return isView(h) ? h : "overview"; });
  const [kiosk, setKiosk] = useState(false);
  const [focus, setFocus] = useState("PUMP-01");
  const [now, setNow] = useState(new Date());
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(id); }, []);

  // The catalogue is the page's skeleton: without it there is nothing to show, so retry every 5 s.
  useEffect(() => {
    let stop = false, timer = 0;
    const load = () => api.catalog().then((c) => { if (!stop) { setCat(c); setCatError(null); } })
      .catch((e: Error) => { if (!stop) { setCatError(e.message); timer = window.setTimeout(load, 5_000); } });
    load();
    api.overview().then((o) => setRelease(o.release.release)).catch(() => setRelease(null));
    return () => { stop = true; clearTimeout(timer); };
  }, []);
  useEffect(() => { history.replaceState(null, "", `#${view}`); }, [view]);

  // Control-room mode: full screen, the three views rotating every 20 s. Leaving full screen (Esc) leaves the mode.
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

  // One-key shortcuts: 1/2/3 views, T theme, F control room. Never with modifiers nor while typing in a field.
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

  // Arrow keys between tabs (the WAI-ARIA "tabs" pattern)
  const onTabKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const i = VIEWS.findIndex(([x]) => x === view), n = VIEWS.length;
    const next = VIEWS[(i + (e.key === "ArrowRight" ? 1 : n - 1)) % n][0];
    setView(next);
    document.getElementById(`tab-${next}`)?.focus();
  };

  // Picking an asset on the schematic: highlight its card and bring it into view.
  const pick = (id: string) => {
    setFocus(id);
    requestAnimationFrame(() => document.getElementById(`asset-${id}`)?.scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" }));
  };

  const catalog = cat?.assets;
  const newest = Math.max(0, ...Object.values(live.last).map((r) => r.time));
  const delayS = newest ? Math.max(0, now.getTime() / 1000 - newest) : null;
  const sh = cat?.shifts.length ? currentShift(cat.shifts, now, cat.timezone) : null;
  const trust = { release, connected: live.connected, delayS };
  const ops = catalog && <Operation catalog={catalog} {...live} theme={theme} focus={focus} />;
  return (
    <div className={`shell ${kiosk ? "kiosk" : ""}`}>
      <a className="skip" href="#content">Skip to content</a>
      <header className="topbar">
        <div className="brand"><div className="brand-mark" aria-hidden="true"><Logo size={20} /></div>
          <div><b>Line 1</b><small>Simulated plant · {catalog ? Object.keys(catalog).length : "—"} assets</small></div></div>
        <nav className="tabs" role="tablist" aria-label="Views" onKeyDown={onTabKey}>
          {VIEWS.map(([id, label, key]) => (
            <button key={id} id={`tab-${id}`} className="tab" role="tab" aria-selected={view === id} aria-controls="content"
                    tabIndex={view === id ? 0 : -1} onClick={() => setView(id)} title={`Shortcut: ${key}`}>{label}</button>))}
        </nav>
        <div className="spacer" />
        <div className="meta">
          <span className={`live ${live.connected ? "" : "off"}`} role="status" aria-live="polite">
            <span className={`dot ${live.connected ? "pulse" : ""}`} style={{ color: live.connected ? "var(--ok)" : "var(--bad)" }} aria-hidden="true" />
            <span className="label">{live.connected ? "Live" : live.error ? "Offline" : "Connecting…"}</span>
            {live.connected && delayS != null && <span className="mono">lag {num(delayS, 1)} s</span>}
            {!live.connected && live.error && <span>{live.error}</span>}
          </span>
          {sh && <span>Shift <b>{sh.name}</b></span>}
          <span className="clock" aria-hidden="true">{hhmmss(now)}</span>
          <button className={`icon-btn ${kiosk ? "on" : ""}`} onClick={toggleKiosk} aria-pressed={kiosk} title="Control room (F)">
            {kiosk ? "Exit" : "Control room"}
          </button>
          <button className="icon-btn" onClick={toggle} aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"} title="Theme (T)">
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
      </header>

      {catError && !cat && <div className="card empty" role="alert">Could not reach the API ({catError}). Retrying…</div>}

      {cat && catalog && (
        <main id="content" key={view} className="view" role="tabpanel" aria-labelledby={`tab-${view}`} tabIndex={-1}>
          {view === "overview" ? (
            <>
              <Hero biz={biz} shifts={cat.shifts} timezone={cat.timezone} now={now} catalog={catalog} last={live.last}
                    state={live.state} focus={focus} onFocus={pick} />
              <Operation catalog={catalog} {...live} theme={theme} focus={focus} compact />
              <RiskSection catalog={catalog} biz={biz} theme={theme} />
              <Management catalog={catalog} theme={theme} biz={biz} trust={trust} compact />
            </>
          ) : view === "operations" ? (
            <>
              {ops}
              <RiskSection catalog={catalog} biz={biz} theme={theme} />
            </>
          ) : (
            <Management catalog={catalog} theme={theme} biz={biz} trust={trust} />
          )}
        </main>
      )}

      <footer className="foot">
        <span>Stable release: <span className="mono">{release ?? "—"}</span> · read-only</span>
        <span>Data: gold (KPIs) · live TimescaleDB (operations) · ml.predictions (alerts)</span>
        <span className="spacer" />
        <span>Shortcuts: 1 2 3 views · T theme · F control room</span>
      </footer>
    </div>
  );
}
