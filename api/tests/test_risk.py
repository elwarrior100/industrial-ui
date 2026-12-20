from datetime import datetime, timedelta, timezone

from app.risk import build_risk, level, trend

NOW = datetime(2026, 12, 15, 12, 30, tzinfo=timezone.utc)


def t1(asset, hours_ago, score, threshold=0.14, provisional=False):
    h = NOW.replace(minute=0) - timedelta(hours=hours_ago)
    return {"asset_id": asset, "hour_utc": h.isoformat(), "task": "T1", "score": score, "threshold": threshold,
            "alarm": score > threshold, "model_version": "v2", "provisional": provisional}


def t2(asset, hours_ago, current, predicted, signal="bearing_temp"):
    h = NOW.replace(minute=0) - timedelta(hours=hours_ago)
    return {"asset_id": asset, "hour_utc": h.isoformat(), "task": "T2", "score": None, "threshold": None,
            "alarm": None, "signal": signal, "current": current, "predicted": predicted, "model_version": "v2"}


def test_levels_are_the_distance_to_the_alarm_threshold_not_a_probability():
    assert [level(r) for r in (0.2, 0.5, 0.99, 1.0, 3.0)] == ["baixo", "medio", "medio", "alto", "alto"]


def test_trend_compares_the_last_hour_with_the_six_before():
    assert trend([0.1, 0.1]) is None
    assert trend([0.1] * 6 + [0.5]) == "a_subir"
    assert trend([0.6] * 6 + [0.2]) == "a_descer"
    assert trend([0.3, 0.35, 0.3, 0.32]) == "estavel"


def test_a_pump_climbing_to_the_alarm():
    rows = [t1("PUMP-01", h, s) for h, s in [(6, 0.02), (5, 0.02), (4, 0.03), (3, 0.05), (2, 0.09), (1, 0.16)]]
    rows += [t2("PUMP-01", 1, 61.0, 63.5)]
    r = build_risk(rows, ["PUMP-01"], NOW)["PUMP-01"]
    assert r["level"] == "alto" and r["trend"] == "a_subir" and r["alarms_24h"] == 1
    assert r["ratio"] == round(0.16 / 0.14, 3) and [h["ratio"] for h in r["history"]][0] == round(0.02 / 0.14, 3)
    assert r["forecast"] == {"signal": "bearing_temp", "current": 61.0, "predicted": 63.5, "delta": 2.5,
                             "hour_utc": r["history"][-1]["hour_utc"]}


def test_no_recent_prediction_is_no_data_but_keeps_the_history():
    r = build_risk([t1("MOTOR-01", 5, 0.2)], ["MOTOR-01"], NOW)["MOTOR-01"]
    assert r["level"] == "sem_dados" and r["ratio"] is None and r["trend"] is None
    assert r["alarms_24h"] == 1 and len(r["history"]) == 1 and r["forecast"] is None


def test_an_asset_without_a_model_says_so():
    r = build_risk([t1("PUMP-01", 1, 0.01)], ["PUMP-01", "CHILLER-01"], NOW)["CHILLER-01"]
    assert r["level"] == "sem_modelo" and r["history"] == [] and r["model_version"] is None


def test_provisional_data_is_flagged():
    assert build_risk([t1("PUMP-01", 1, 0.01, provisional=True)], ["PUMP-01"], NOW)["PUMP-01"]["provisional_data"]


def test_the_pump_of_20_12_the_model_warned_before_the_fault():
    """20-12 na Oracle: alarme do T1 desde a hora das 10:00, avaria às 14:31 até 15:36, sem previsão nas horas da falha."""
    now = datetime(2026, 12, 20, 16, 30, tzinfo=timezone.utc)
    day = now.replace(hour=0, minute=0)
    rows = [{"asset_id": "PUMP-01", "hour_utc": (day + timedelta(hours=h)).isoformat(), "task": "T1",
             "score": s, "threshold": 0.138, "alarm": s > 0.138} for h, s in ((8, 0.02), (9, 0.03), (10, 0.95),
                                                                              (11, 0.96), (12, 0.98), (13, 0.93))]
    fault = {"asset": "PUMP-01", "start": "2026-12-20T14:31:32+00:00", "end": "2026-12-20T15:36:06+00:00"}
    r = build_risk(rows, ["PUMP-01"], now, [fault])["PUMP-01"]
    assert r["level"] == "sem_dados"                                   # a última previsão é das 13:00: > 3 h
    w = r["fault"]["warning"]
    assert w == {"warned": True, "first_alarm_hour_utc": "2026-12-20T10:00:00+00:00", "lead_min": 211}  # 14:31 - 11:00
    assert r["fault"]["end"] == "2026-12-20T15:36:06+00:00"


def test_a_fault_without_an_alarm_before_it_says_the_model_did_not_warn():
    rows = [t1("MOTOR-01", h, 0.01) for h in range(1, 8)]
    start = (NOW.replace(minute=0) - timedelta(minutes=20)).isoformat()
    r = build_risk(rows, ["MOTOR-01"], NOW, [{"asset": "MOTOR-01", "start": start, "end": None}])["MOTOR-01"]
    assert r["fault"]["warning"] == {"warned": False} and r["fault"]["end"] is None


def test_without_predictions_before_the_fault_we_do_not_know():
    r = build_risk([], ["MOTOR-01"], NOW, [{"asset": "MOTOR-01", "start": NOW.isoformat(), "end": None}])["MOTOR-01"]
    assert r["fault"]["warning"] is None and r["level"] == "sem_modelo"


def test_state_changes_become_fault_episodes():
    from app.sources import episodes
    t = lambda h, m: datetime(2026, 12, 20, h, m, tzinfo=timezone.utc)  # noqa: E731
    changes = [{"asset": "PUMP-01", "time": t(10, 0), "value": 2}, {"asset": "PUMP-01", "time": t(14, 31), "value": 3},
               {"asset": "PUMP-01", "time": t(15, 36), "value": 1}, {"asset": "MOTOR-01", "time": t(16, 0), "value": 3}]
    assert episodes(changes) == [
        {"asset": "PUMP-01", "start": t(14, 31).isoformat(), "end": t(15, 36).isoformat()},
        {"asset": "MOTOR-01", "start": t(16, 0).isoformat(), "end": None}]
