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
