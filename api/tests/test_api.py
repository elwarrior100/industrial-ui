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
