import os

os.environ["UI_DEMO"] = "1"
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

c = TestClient(app)


def test_health_says_which_source():
    assert c.get("/api/health").json() == {"ok": True, "source": "demo"}


def test_overview_has_every_asset_and_signal():
    o = c.get("/api/overview").json()
    assert set(o["state"]) == {"PUMP-01", "MOTOR-01", "CHILLER-01"}
    assert {(r["asset"], r["tag"]) for r in o["live"]} >= {("PUMP-01", "flow_rate"), ("CHILLER-01", "chw_flow")}


def test_kpis_one_row_per_day_shift_asset():
    rows = c.get("/api/kpis?days=3").json()
    assert len(rows) == 3 * 3 * 3
    assert all(0 <= r["availability"] <= 1 for r in rows)


def test_kpis_refuses_silly_ranges():
    assert c.get("/api/kpis?days=0").status_code == 422
    assert c.get("/api/kpis?days=1000").status_code == 422


def test_catalog_has_assets_and_the_shift_plan():
    cat = c.get("/api/catalog").json()
    assert [s["name"] for s in cat["shifts"]] == ["A", "B", "C"]
    assert cat["assets"]["PUMP-01"]["nominal_kw"] > 0


def test_an_unknown_api_path_is_a_json_404_not_the_page():
    r = c.get("/api/kpi")
    assert r.status_code == 404 and r.json()["error"]


def test_every_answer_has_the_security_headers():
    r = c.get("/api/health")
    assert "default-src 'self'" in r.headers["content-security-policy"]
    assert r.headers["x-content-type-options"] == "nosniff"


def test_overview_has_state_alarm_and_release():
    o = c.get("/api/overview").json()
    assert set(o["alarm"]) == set(o["state"]) and o["release"]["release"].startswith("gold-v")


def test_kpis_bring_the_sums_for_ratio_of_sums():
    r = c.get("/api/kpis?days=1").json()[0]
    assert {"run_planned_s", "planned_with_data_s", "energy_s", "useful_kwh", "useful_basis_kwh"} <= set(r)


def test_a_database_down_is_503():
    import app.main as m

    class Down:
        name = "postgres"

        def release(self):
            raise m.SourceUnavailable("connection refused")

        def snapshot(self):
            raise m.SourceUnavailable("connection refused")

    old_src, old_snap = m.src, m.snap
    m.src, m.snap = Down(), m.Snapshot(Down(), ttl=1.0)
    try:
        r = c.get("/api/overview")
        assert r.status_code == 503 and r.json()["error"] == "base de dados indisponível"
    finally:
        m.src, m.snap = old_src, old_snap


def test_risk_has_every_asset_and_never_a_percentage():
    r = c.get("/api/risk").json()
    assert set(r["assets"]) == {"PUMP-01", "MOTOR-01", "CHILLER-01"}
    assert r["assets"]["CHILLER-01"]["level"] == "sem_modelo"
    assert r["assets"]["PUMP-01"]["level"] in {"baixo", "medio", "alto"} and len(r["assets"]["PUMP-01"]["history"]) == 24
    assert "probabilidade" in r["note"]


def test_big_answers_are_gzipped_but_the_live_stream_is_not():
    r = c.get("/api/risk", headers={"Accept-Encoding": "gzip"})
    assert r.headers.get("content-encoding") == "gzip"
    with c.stream("GET", "/api/live/stream", headers={"Accept-Encoding": "gzip"}) as s:
        assert "content-encoding" not in s.headers
        assert next(s.iter_lines()).startswith("data: ")


def test_the_live_stream_keeps_its_pace_when_the_query_is_slow(monkeypatch):
    """Na Oracle a consulta ao vivo demora ~1,5 s: o intervalo entre eventos tem de continuar LIVE_EVERY_S, não
    LIVE_EVERY_S + o tempo da consulta (eram 3,5 s e um pico de 3 s podia não aparecer na página)."""
    import time

    import app.main as m

    class Slow:
        def get(self):
            time.sleep(0.3)
            return {"live": [], "state": {}, "alarm": {}}

    monkeypatch.setattr(m, "snap", Slow())
    monkeypatch.setattr(m, "LIVE_EVERY_S", 0.5)
    seen = []
    with c.stream("GET", "/api/live/stream") as s:
        for line in s.iter_lines():
            if line.startswith("data: "):
                seen.append(time.monotonic())
                if len(seen) == 4:
                    break
    gaps = [b - a for a, b in zip(seen, seen[1:])]
    assert max(gaps) < 0.65, gaps                               # 0,5 s, não 0,8 s
