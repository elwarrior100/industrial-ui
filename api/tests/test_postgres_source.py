"""A fonte real sem Postgres: uma pool falsa que regista o SQL e devolve linhas preparadas."""
from contextlib import contextmanager
from datetime import date, datetime, timezone
from decimal import Decimal

import pytest

from app.sources import STALE_S, PostgresSource, SourceUnavailable, state_from


class FakePool:
    def __init__(self, *answers):
        self.answers, self.sql = list(answers), []

    @contextmanager
    def connection(self):
        pool = self

        class Conn:
            def execute(self, sql, args):
                pool.sql.append((" ".join(sql.split()), args))
                answer = pool.answers.pop(0)
                if isinstance(answer, Exception):
                    raise answer

                class Cur:
                    def fetchall(self):
                        return answer
                return Cur()
        yield Conn()


def source(serving=(), live=()):
    s = PostgresSource.__new__(PostgresSource)          # sem abrir pools verdadeiras
    s.serving, s.live_db = FakePool(*serving), FakePool(*live)
    return s


def test_the_release_comes_from_the_view_the_bi_publishes():
    s = source(serving=[[{"release": "gold-v1.0.0_202612090240", "day": date(2026, 12, 8)}]])
    assert s.release() == {"release": "gold-v1.0.0_202612090240", "day": "2026-12-08"}
    assert "FROM gold.release_status" in s.serving.sql[0][0]


def test_no_release_yet_is_none_not_an_error():
    assert source(serving=[[]]).release() == {"release": None, "day": None}


def test_kpis_are_plain_json_values():
    row = {"production_date": date(2026, 12, 8), "shift": "A", "asset_id": "PUMP-01",
           "availability": Decimal("0.981234"), "kwh_per_m3": float("nan"), "failures": 0}
    out = source(serving=[[row]]).kpis(7)
    assert out == [{"production_date": "2026-12-08", "shift": "A", "asset_id": "PUMP-01", "availability": 0.981234,
                    "kwh_per_m3": None, "failures": 0}]


def test_predictions_have_iso_hours_and_floats():
    row = {"asset_id": "PUMP-01", "hour_utc": datetime(2026, 12, 9, 10, tzinfo=timezone.utc), "task": "T1",
           "score": Decimal("0.7"), "threshold": 0.6, "alarm": True}
    assert source(serving=[[row]]).predictions()[0] == {**row, "hour_utc": "2026-12-09T10:00:00+00:00", "score": 0.7}


def test_a_database_error_is_source_unavailable():
    import psycopg
    with pytest.raises(SourceUnavailable):
        source(serving=[psycopg.OperationalError("connection refused")]).release()


NOW = 1_800_000_000.0


def readings(asset, age=1.0):
    return [{"asset": asset, "tag": "power_kw", "time": NOW - age, "value": 20.0}]


def test_the_state_comes_from_the_equipment_enum():
    rows = readings("PUMP-01") + readings("MOTOR-01") + readings("CHILLER-01")
    flags = [{"asset": "PUMP-01", "tag": "state", "value": 3.0}, {"asset": "MOTOR-01", "tag": "state", "value": 4.0},
             {"asset": "CHILLER-01", "tag": "state", "value": 1.0}]
    assert state_from(rows, flags, NOW) == {"PUMP-01": "fault", "MOTOR-01": "maintenance", "CHILLER-01": "standby"}


def test_no_data_when_collection_stopped_disconnected_or_unknown():
    rows = readings("PUMP-01", age=STALE_S + 5) + readings("MOTOR-01") + readings("CHILLER-01")
    flags = [{"asset": "PUMP-01", "tag": "state", "value": 2.0}, {"asset": "MOTOR-01", "tag": "state", "value": 2.0},
             {"asset": "MOTOR-01", "tag": "Connected", "value": 0.0}, {"asset": "CHILLER-01", "tag": "state", "value": 9}]
    assert state_from(rows, flags, NOW) == {"PUMP-01": "no_data", "MOTOR-01": "no_data", "CHILLER-01": "no_data"}


def test_snapshot_keeps_only_page_signals_and_reads_flags_in_a_recent_window():
    now = __import__("time").time()
    live = [{"asset": "PUMP-01", "tag": "flow_rate", "time": now, "value": 219.0},
            {"asset": "PUMP-01", "tag": "run_hours", "time": now, "value": 12.0}]
    flags = [{"asset": "PUMP-01", "tag": "state", "value": 2.0}, {"asset": "PUMP-01", "tag": "alarm", "value": 1.0}]
    s = source(live=[live, flags])
    rows, state, alarm = s.snapshot()
    assert [r["tag"] for r in rows] == ["flow_rate"]
    assert state["PUMP-01"] == "run" and state["MOTOR-01"] == "no_data"
    assert alarm == {"PUMP-01": True, "MOTOR-01": False, "CHILLER-01": False}
    flags_sql = s.live_db.sql[1][0]
    assert "interval '15 minutes'" in flags_sql and "LATERAL" not in flags_sql   # 20-12: o LATERAL levava 35 s


def test_ml_rows_bring_t1_and_t2_as_plain_values():
    from datetime import datetime, timezone
    from decimal import Decimal
    row = {"asset_id": "PUMP-01", "hour_utc": datetime(2026, 12, 9, 10, tzinfo=timezone.utc), "task": "T2",
           "score": None, "threshold": None, "alarm": None, "signal": "bearing_temp", "current": Decimal("43.7"),
           "predicted": 43.2, "model_version": "v2", "provisional": True}
    out = source(serving=[[row]]).ml_rows()[0]
    assert out["hour_utc"] == "2026-12-09T10:00:00+00:00" and out["current"] == 43.7 and out["signal"] == "bearing_temp"
