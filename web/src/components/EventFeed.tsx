import type { LiveEvent } from "../lib/live";
import { hhmmss, STATE_LABEL } from "../lib/format";

/** What changed since the page opened: starts, stops, lost data. */
export function EventFeed({ events }: { events: LiveEvent[] }) {
  return (
    <div className="card">
      <div className="card-head"><div><h3 className="card-title">Events</h3><div className="card-sub">state changes since you opened the page</div></div></div>
      <div className="feed rows">
        {events.length === 0 && <div className="empty">Waiting for the first change…</div>}
        {events.map((e, i) => (
          <div className="row" key={e.at + e.asset + i}>
            <span className={`chip state ${e.to}`} style={{ marginLeft: 0 }}>{STATE_LABEL[e.to]}</span>
            <span><b className="mono">{e.asset}</b> {e.from ? <>was {STATE_LABEL[e.from].toLowerCase()}</> : "now"}</span>
            <span className="when">{hhmmss(e.at)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
