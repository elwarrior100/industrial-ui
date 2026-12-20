"""O risco de avaria por ativo, a partir das previsões do ML do modbus (`ml.predictions`, ADR-027 da Fase 8).

Ao vivo há duas tarefas (pipelines/src/ml/live.py, de hora a hora, só com o ativo a trabalhar):
  - T1 "avaria em breve": `score` e `threshold` por hora; `alarm` = score > threshold (o alarme do modelo);
  - T2 "temperatura da próxima hora": `signal` (bearing_temp / winding_temp), `current` e `predicted`.
O T4 (degradação lenta) e o T5 (saúde dos sensores) só existem no backtest: quando escreverem ao vivo, entram aqui.

O `score` NÃO é uma probabilidade (o modelo não está calibrado), por isso a página nunca mostra "73 % de risco".
Mostra o nível pela distância ao limiar do alarme: `ratio = score / threshold`, e
  - alto  : ratio ≥ 1    (o modelo deu alarme)
  - médio : ratio ≥ 0,5  (a meio caminho do alarme)
  - baixo : abaixo disso.
Sem previsão nas últimas STALE_H horas: "sem_dados" (parado, em falha, ou o ml_hourly não correu); sem nenhuma
previsão do T1 nas 24 h nem modelo para o ativo: "sem_modelo" (hoje o chiller).

A última avaria das 24 h (o enum `state` ao vivo, sources.faults) explica o "sem previsão" (o ml_hourly não prevê com
o ativo em falha) e responde a "o modelo avisou?": houve alarme do T1 nas WARN_H horas antes do início? O aviso conta
a partir do FIM da hora prevista (a previsão da hora das 10:00 só existe depois das 11:00), por isso a antecedência
nunca é otimista.
"""
from __future__ import annotations

from datetime import datetime, timedelta

HIGH, MEDIUM = 1.0, 0.5
STALE_H = 3                 # a previsão de uma hora fechada chega ~1 h depois; 3 h sem nenhuma é sinal de paragem
WARN_H = 6                  # o horizonte do T1 ("avaria nas próximas 6 h", ADR-027)
TREND_DELTA = 0.15          # variação do ratio (última hora contra a média das 6 anteriores) para dizer "a subir"


def _hour(v) -> datetime:
    return v if isinstance(v, datetime) else datetime.fromisoformat(v)


def level(ratio: float) -> str:
    return "alto" if ratio >= HIGH else "medio" if ratio >= MEDIUM else "baixo"


def trend(ratios: list[float]) -> str | None:
    """A última hora contra a média das (até) 6 anteriores. Precisa de pelo menos 3 horas."""
    if len(ratios) < 3:
        return None
    before = ratios[-7:-1]
    d = ratios[-1] - sum(before) / len(before)
    return "a_subir" if d > TREND_DELTA else "a_descer" if d < -TREND_DELTA else "estavel"


def warning(t1: list[dict], start: datetime) -> dict | None:
    """O modelo avisou a avaria que começou em `start`? None se não houve previsões nas WARN_H h antes (não se sabe)."""
    before = [r for r in t1 if start - timedelta(hours=WARN_H) <= _hour(r["hour_utc"]) + timedelta(hours=1) <= start]
    if not before:
        return None
    alarms = [r for r in before if r.get("alarm")]
    if not alarms:
        return {"warned": False}
    first = _hour(alarms[0]["hour_utc"])
    return {"warned": True, "first_alarm_hour_utc": first.isoformat(),
            "lead_min": int((start - first - timedelta(hours=1)).total_seconds() // 60)}


def build_risk(rows: list[dict], assets, now: datetime, faults: list[dict] = ()) -> dict:
    """`rows`: as linhas de `ml.predictions` das últimas 24 h (T1 e T2), qualquer ordem. `faults`: os episódios de
    avaria das últimas 24 h ({asset, start, end}; end None se ainda dura)."""
    out = {}
    for asset in assets:
        t1 = sorted((r for r in rows if r["asset_id"] == asset and r["task"] == "T1" and r.get("score") is not None
                     and r.get("threshold")), key=lambda r: _hour(r["hour_utc"]))
        t2 = sorted((r for r in rows if r["asset_id"] == asset and r["task"] == "T2" and r.get("predicted") is not None),
                    key=lambda r: _hour(r["hour_utc"]))
        history = [{"hour_utc": _hour(r["hour_utc"]).isoformat(), "ratio": round(r["score"] / r["threshold"], 3),
                    "alarm": bool(r.get("alarm"))} for r in t1]
        ratios = [h["ratio"] for h in history]
        last = t1[-1] if t1 else None
        fresh = last is not None and now - _hour(last["hour_utc"]) <= timedelta(hours=STALE_H)
        forecast = None
        if t2 and now - _hour(t2[-1]["hour_utc"]) <= timedelta(hours=STALE_H):
            f = t2[-1]
            forecast = {"signal": f["signal"], "current": round(f["current"], 2), "predicted": round(f["predicted"], 2),
                        "delta": round(f["predicted"] - f["current"], 2), "hour_utc": _hour(f["hour_utc"]).isoformat()}
        mine = sorted((f for f in faults if f["asset"] == asset), key=lambda f: _hour(f["start"]))
        fault = None
        if mine:
            f = mine[-1]
            fault = {"start": _hour(f["start"]).isoformat(), "end": f["end"] and _hour(f["end"]).isoformat(),
                     "warning": warning(t1, _hour(f["start"]))}
        out[asset] = {
            "level": (level(ratios[-1]) if fresh else "sem_dados") if t1 else "sem_modelo",
            "ratio": ratios[-1] if fresh else None,
            "trend": trend(ratios) if fresh else None,
            "alarms_24h": sum(h["alarm"] for h in history),
            "peak_ratio_24h": max(ratios) if ratios else None,
            "last_hour_utc": history[-1]["hour_utc"] if history else None,
            "history": history,
            "forecast": forecast,
            "model_version": (last or (t2[-1] if t2 else {})).get("model_version"),
            "provisional_data": bool(last and last.get("provisional")),
            "fault": fault,
        }
    return out
