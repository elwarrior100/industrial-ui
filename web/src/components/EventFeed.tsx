import type { LiveEvent } from "../lib/live";
import { STATE_LABEL } from "../lib/format";

/** O que mudou desde que a página abriu: arranques, paragens, perdas de dados. */
export function EventFeed({ events }: { events: LiveEvent[] }) {
  return (
    <div className="card">
      <div className="card-head"><div><div className="card-title">Acontecimentos</div><div className="card-sub">mudanças de estado desde que abriste a página</div></div></div>
      <div className="feed">
        {events.length === 0 && <div className="empty">À espera da primeira mudança…</div>}
        {events.map((e, i) => (
          <div className="feed-row" key={e.at + e.asset + i}>
            <span className={`feed-dot ${e.to}`} />
            <div><b>{e.asset}</b> {e.from ? <>passou de <i>{STATE_LABEL[e.from]}</i> a </> : "está "}<b className={`txt-${e.to}`}>{STATE_LABEL[e.to]}</b></div>
            <span className="when">{new Date(e.at).toLocaleTimeString("pt-PT")}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
