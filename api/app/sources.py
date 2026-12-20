"""De onde vêm os dados: o Postgres real (só leitura) ou uma demonstração gerada aqui, para desenvolver sem cluster.

As duas fontes devolvem exatamente as mesmas formas (dicionários simples, prontos para JSON), por isso a página não
sabe nem quer saber qual está a usar. A real lê:
  - SERVING_DSN: o Postgres do BI. `gold.kpi_asset_shift` (KPIs por turno da release estável), `gold.release_status`
    (a release do `LATEST_STABLE`) e `ml.predictions`.
  - LIVE_DSN: a base ingest. `live.readings` (TimescaleDB, as leituras dos últimos 7 dias).
Ambas com um papel só de leitura (`ui_reader`), nunca a chave de outro componente.

O contrato com o modbus (nomes dos sinais, enum `state`, colunas do gold) está copiado aqui de propósito (ADR-029: sem
dependência de código). As fontes: `docs/register-map.md` (sinais, unidades, valores típicos do simulador, enum
`state`), `pipelines/src/gold/build.py` (colunas de `kpi_asset_shift`) e `pipelines/src/gold/serving.py` (vistas do
schema `gold`). Os testes (`tests/test_contract.py`) fixam esta cópia: se o modbus mudar, muda-se aqui e lá.
"""
from __future__ import annotations

import math
import random
import time
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

# Os ativos e os sinais que a página mostra: os nomes do simulador (register-map.md) e o valor típico (nominal do
# simulador a trabalhar). `ref_kw` é a potência de referência do mostrador "carga" (≈ 1,3 × a típica): uma escolha da
# página, não um dado do gold.
ASSETS = {
    "PUMP-01": {"type": "pump", "label": "Bomba de água", "ref_kw": 32.0, "tags": {
        "flow_rate": ("m³/h", 220.0), "outlet_pressure": ("bar", 5.0), "inlet_pressure": ("bar", 2.3),
        "power_kw": ("kW", 25.0), "vibration_rms": ("mm/s", 2.5), "bearing_temp": ("°C", 55.0),
        "motor_current": ("A", 42.0)}},
    "MOTOR-01": {"type": "motor", "label": "Motor do transportador", "ref_kw": 39.0, "tags": {
        "speed_rpm": ("rpm", 1480.0), "torque": ("N·m", 180.0), "power_kw": ("kW", 30.0),
        "winding_temp": ("°C", 75.0), "vibration_rms": ("mm/s", 2.0), "current": ("A", 40.0)}},
    "CHILLER-01": {"type": "chiller", "label": "Chiller", "ref_kw": 156.0, "tags": {
        "chw_flow": ("m³/h", 103.0), "inlet_temp": ("°C", 12.0), "outlet_temp": ("°C", 7.0),
        "power_kw": ("kW", 120.0), "ambient_temp": ("°C", 25.0)}},
}
SHIFTS = ("A", "B", "C")

# O enum `state` (register-map.md §3.1 e §5.1) traduzido para os estados da página.
STATE_ENUM = {
    "pump": {0: "stopped", 1: "starting", 2: "run", 3: "fault", 4: "maintenance"},
    "motor": {0: "stopped", 1: "starting", 2: "run", 3: "fault", 4: "maintenance"},
    "chiller": {0: "stopped", 1: "standby", 2: "run", 3: "fault"},
}
STALE_S = 60          # sem nenhuma leitura do ativo há mais do que isto: "sem dados" (a recolha parou)
FLAGS_WINDOW = "15 minutes"               # 3 snapshots do collector (ADR-032 do modbus: de 5 em 5 min)
FLAGS = ("state", "alarm", "Connected")   # sinais publicados só quando mudam: o último valor pode ter horas

# As colunas de `gold.kpi_asset_shift` que a página usa. Os rácios de vários turnos calculam-se no browser como rácio
# das somas (ADR-026 §1.1 do modbus), por isso vêm também os numeradores e denominadores, não só os rácios do turno.
KPI_COLUMNS = ("production_date", "shift", "asset_id", "hours", "run_s", "fault_s", "no_data_s", "planned_with_data_s",
               "run_planned_s", "failures", "energy_kwh", "energy_s", "volume_m3", "useful_kwh", "useful_basis_kwh",
               "availability", "kwh_per_m3", "mtbf_h", "coverage", "efficiency", "cop")


class SourceUnavailable(RuntimeError):
    """A base de dados não respondeu: a API devolve 503 em vez de um erro 500 genérico."""


def catalog() -> dict:
    """Ativos, sinais e unidades: a página monta-se a partir disto."""
    return {a: {"type": m["type"], "label": m["label"], "nominal_kw": m["ref_kw"],
                "tags": {t: {"unit": u, "typical": base} for t, (u, base) in m["tags"].items()}}
            for a, m in ASSETS.items()}


# O plano de turnos (pipelines/src/gold/plan.yaml do modbus, hora de Lisboa): A 06h, B 14h, C 22h.
SHIFT_PLAN = [{"name": "A", "start": "06:00"}, {"name": "B", "start": "14:00"}, {"name": "C", "start": "22:00"}]
TIMEZONE = "Europe/Lisbon"


def _plain(v):
    """Um valor do Postgres pronto para JSON: Decimal → float; NaN/infinito → None (o JSON não os aceita)."""
    if isinstance(v, Decimal):
        v = float(v)
    if isinstance(v, float) and not math.isfinite(v):
        return None
    return v


def state_from(rows: list[dict], flags: list[dict], now: float | None = None) -> dict[str, str]:
    """O estado de cada ativo a partir do enum `state` do equipamento. "Sem dados" se a recolha parou (nenhuma leitura
    do ativo há mais de STALE_S), se o gateway diz que o equipamento não responde (`Connected` = 0) ou se o `state`
    não é conhecido. `rows`: leituras recentes (asset, tag, time, value); `flags`: o último valor de FLAGS por ativo."""
    now = time.time() if now is None else now
    newest: dict[str, float] = {}
    for r in rows:
        newest[r["asset"]] = max(newest.get(r["asset"], 0.0), r["time"])
    last = {(f["asset"], f["tag"]): f["value"] for f in flags}
    out = {}
    for a, m in ASSETS.items():
        v = last.get((a, "state"))
        if now - newest.get(a, 0.0) > STALE_S or last.get((a, "Connected")) == 0 or v is None:
            out[a] = "no_data"
        else:
            out[a] = STATE_ENUM[m["type"]].get(int(v), "no_data")
    return out


FAULT = 3                                  # o valor do enum `state` para "fault" em todos os tipos (STATE_ENUM)


def episodes(changes: list[dict]) -> list[dict]:
    """De mudanças do `state` (asset, time, value; por ativo e por tempo) aos episódios de avaria {asset, start, end}."""
    out, open_ = [], {}
    for r in changes:
        a, at = r["asset"], r["time"].isoformat() if hasattr(r["time"], "isoformat") else r["time"]
        if r["value"] == FAULT and a not in open_:
            open_[a] = {"asset": a, "start": at, "end": None}
            out.append(open_[a])
        elif r["value"] != FAULT and a in open_:
            open_.pop(a)["end"] = at
    return out


class DemoSource:
    """Dados inventados mas plausíveis (ondas lentas + ruído + uma avaria de vez em quando). Determinista por dia."""

    name = "demo"

    def snapshot(self) -> tuple[list[dict], dict[str, str], dict[str, bool]]:
        """(leituras, estado por ativo, alarme por ativo), as mesmas formas da fonte real."""
        now = time.time()
        down = int(now // 600) % 9 == 0                                   # o motor pára 10 min em cada 90
        out = []
        for i, (a, m) in enumerate(ASSETS.items()):
            for j, (t, (_, base)) in enumerate(m["tags"].items()):
                wave = math.sin(now / 90 + i * 3 + j) * 0.04 + math.sin(now / 13) * 0.01
                moving = t in ("speed_rpm", "torque", "power_kw", "current")
                v = 0.0 if a == "MOTOR-01" and down and moving else base * (1 + wave + random.gauss(0, 0.01))
                out.append({"asset": a, "tag": t, "time": now, "value": round(v, 3)})
        state = {a: ("stopped" if a == "MOTOR-01" and down else "run") for a in ASSETS}
        return out, state, {a: False for a in ASSETS}

    def kpis(self, days: int) -> list[dict]:
        rows = []
        today = datetime.now(timezone.utc).date()
        for d in range(days, 0, -1):
            day = today - timedelta(days=d)
            rnd = random.Random(day.toordinal())
            for s in SHIFTS:
                for a, m in ASSETS.items():
                    planned = 8 * 3600 - (rnd.choice((0, 0, 0, 3600)) if a == "CHILLER-01" else 0)
                    no_data = rnd.choice((0, 0, 0, 30, 120))
                    with_data = planned - no_data
                    run_planned = int(with_data * min(1.0, max(0.55, rnd.gauss(0.93, 0.05))))
                    failures = rnd.choice((0, 0, 0, 0, 1))
                    energy = m["tags"]["power_kw"][1] * run_planned / 3600 * rnd.uniform(0.95, 1.05)
                    volume = 220.0 * run_planned / 3600 * rnd.uniform(0.97, 1.03) if a == "PUMP-01" else None
                    ratio = rnd.uniform(3.6, 4.4) if m["type"] == "chiller" else rnd.uniform(0.62, 0.74)
                    rows.append({
                        "production_date": day.isoformat(), "shift": s, "asset_id": a, "hours": 8,
                        "run_s": run_planned, "fault_s": rnd.randint(600, 1800) if failures else 0, "no_data_s": no_data,
                        "planned_with_data_s": with_data, "run_planned_s": run_planned, "failures": failures,
                        "energy_kwh": round(energy, 2), "energy_s": run_planned,
                        "volume_m3": round(volume, 1) if volume else None,
                        "useful_kwh": round(energy * ratio, 3), "useful_basis_kwh": round(energy, 3),
                        "availability": round(run_planned / with_data, 4),
                        "kwh_per_m3": round(energy / volume, 4) if volume else None,
                        "mtbf_h": round(run_planned / 3600 / failures, 2) if failures else None,
                        "coverage": round(1 - no_data / (8 * 3600), 4),
                        "efficiency": round(ratio, 3) if m["type"] in ("pump", "motor") else None,
                        "cop": round(ratio, 2) if m["type"] == "chiller" else None,
                    })
        return rows

    def predictions(self) -> list[dict]:
        return [{k: r[k] for k in ("asset_id", "hour_utc", "task", "score", "threshold", "alarm")}
                for r in self.ml_rows() if r["task"] == "T1"]

    def ml_rows(self) -> list[dict]:
        """24 h de previsões como as do ml_hourly: T1 (avaria em breve) e T2 (temperatura da próxima hora) para a
        bomba e o motor (o chiller não tem modelo). A bomba sobe para o alarme nas últimas horas, o motor fica calmo."""
        now = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0) - timedelta(hours=1)
        rnd = random.Random(now.toordinal())
        out = []
        for a, thr, signal, base in (("PUMP-01", 0.14, "bearing_temp", 55.0), ("MOTOR-01", 0.143, "winding_temp", 75.0)):
            for h in range(24):
                hour = now - timedelta(hours=h)
                climb = max(0.0, (5 - h) / 5) * 0.17 if a == "PUMP-01" else 0.0
                score = max(0.0005, rnd.gauss(0.03, 0.012)) + climb
                common = {"asset_id": a, "hour_utc": hour.isoformat(), "model_version": "v2", "provisional": h < 6}
                out.append({**common, "task": "T1", "score": round(score, 4), "threshold": thr, "alarm": score > thr,
                            "signal": None, "current": None, "predicted": None})
                cur = base + rnd.gauss(0, 0.6) + climb * 25
                out.append({**common, "task": "T2", "score": None, "threshold": None, "alarm": None, "signal": signal,
                            "current": round(cur, 2), "predicted": round(cur + 0.4 + climb * 12, 2)})
        return out

    def faults(self) -> list[dict]:
        """Uma avaria do motor há ~20 h, de 40 min, sem aviso do modelo (o motor está calmo nas previsões)."""
        start = datetime.now(timezone.utc).replace(minute=12, second=0, microsecond=0) - timedelta(hours=20)
        return [{"asset": "MOTOR-01", "start": start.isoformat(), "end": (start + timedelta(minutes=40)).isoformat()}]

    def release(self) -> dict:
        y = date.today() - timedelta(days=1)
        return {"release": f"gold-v1.0.0_{y:%Y%m%d}0240", "day": y.isoformat()}


class PostgresSource:
    """O Postgres real, só leitura. Pools pequenos: a página faz poucas perguntas e baratas."""

    name = "postgres"

    def __init__(self, serving_dsn: str, live_dsn: str):
        from psycopg.rows import dict_row
        from psycopg_pool import ConnectionPool
        kw = {"row_factory": dict_row, "autocommit": True}
        # sem esperar pela base: a API arranca mesmo com ela em baixo (responde 503 até voltar); timeout curto por pedido
        self.serving = ConnectionPool(serving_dsn, min_size=1, max_size=3, kwargs=kw, open=False, timeout=5)
        self.live_db = ConnectionPool(live_dsn, min_size=1, max_size=3, kwargs=kw, open=False, timeout=5)
        self.serving.open(wait=False)
        self.live_db.open(wait=False)

    def _q(self, pool, sql: str, *args) -> list[dict]:
        import psycopg
        from psycopg_pool import PoolTimeout
        try:
            with pool.connection() as c:
                return c.execute(sql, args).fetchall()
        except (psycopg.Error, PoolTimeout) as error:
            first = str(error).splitlines()[0] if str(error) else type(error).__name__
            raise SourceUnavailable(first) from error

    def snapshot(self) -> tuple[list[dict], dict[str, str], dict[str, bool]]:
        """O último valor de cada sinal (últimos 2 min), o estado e o alarme de cada ativo. O `state`, o `alarm` e o
        `Connected` mudam raramente, mas o collector grava o valor em vigor de 5 em 5 min (modbus ADR-032): leem-se nos
        últimos FLAGS_WINDOW. Sem amostra nessa janela a recolha parou, e o ativo fica "sem dados" (como deve).
        Antes ia-se buscar o último de sempre com um LATERAL: o planeador usava o índice por tempo e, para um par que não
        existe (o chiller não tem `alarm`), percorria o chunk inteiro: 35 s na Oracle a 20-12, acima do statement_timeout."""
        rows = self._q(self.live_db, """
            SELECT DISTINCT ON (asset, tag) asset, tag, extract(epoch FROM time)::float AS time, value
            FROM live.readings WHERE time > now() - interval '2 minutes' AND asset = ANY(%s)
            ORDER BY asset, tag, time DESC""", list(ASSETS))
        flags = self._q(self.live_db, f"""
            SELECT DISTINCT ON (asset, tag) asset, tag, value FROM live.readings
            WHERE time > now() - interval '{FLAGS_WINDOW}' AND asset = ANY(%s) AND tag = ANY(%s)
            ORDER BY asset, tag, time DESC""", list(ASSETS), list(FLAGS))
        live = [r for r in rows if r["tag"] in ASSETS[r["asset"]]["tags"]]
        alarm = {a: any(f["value"] == 1 for f in flags if f["asset"] == a and f["tag"] == "alarm") for a in ASSETS}
        return live, state_from(rows, flags), alarm

    def kpis(self, days: int) -> list[dict]:
        rows = self._q(self.serving, f"""
            SELECT {", ".join(KPI_COLUMNS)} FROM gold.kpi_asset_shift WHERE production_date >= current_date - %s::int
            ORDER BY production_date, shift, asset_id""", days)
        return [{k: (v.isoformat() if isinstance(v, date) else _plain(v)) for k, v in r.items()} for r in rows]

    def predictions(self) -> list[dict]:
        rows = self._q(self.serving, """
            SELECT asset_id, hour_utc, task, score, threshold, alarm FROM ml.predictions
            WHERE hour_utc > now() - interval '24 hours' AND task = 'T1' ORDER BY hour_utc DESC""")
        return [{**{k: _plain(v) for k, v in r.items()}, "hour_utc": r["hour_utc"].isoformat()} for r in rows]

    def ml_rows(self) -> list[dict]:
        """T1 e T2 das últimas 24 h (para o risco de avaria, app/risk.py)."""
        rows = self._q(self.serving, """
            SELECT asset_id, hour_utc, task, score, threshold, alarm, signal, current, predicted, model_version,
                   provisional
            FROM ml.predictions WHERE hour_utc > now() - interval '24 hours' AND task IN ('T1', 'T2')""")
        return [{**{k: _plain(v) for k, v in r.items()}, "hour_utc": r["hour_utc"].isoformat()} for r in rows]

    def faults(self) -> list[dict]:
        """As avarias das últimas 24 h, pelo enum `state` ao vivo (3 = fault em todos os tipos): um episódio por entrada
        em falha, com o fim (a saída) ou `None` se ainda dura. Só as mudanças contam (os snapshots do ADR-032 repetem
        o valor). Medido na Oracle a 20-12: ~14 ms (índice asset, tag, time)."""
        rows = self._q(self.live_db, """
            SELECT asset, time, value FROM (
                SELECT asset, time, value, lag(value) OVER (PARTITION BY asset ORDER BY time) AS prev
                FROM live.readings WHERE tag = 'state' AND asset = ANY(%s) AND time > now() - interval '24 hours') x
            WHERE prev IS DISTINCT FROM value ORDER BY asset, time""", list(ASSETS))
        return episodes(rows)

    def release(self) -> dict:
        # `gold.release_status` é a vista que o modbus publica para o BI (gold/serving.py). Não há `gold.latest_stable`
        # (a tabela é `serving.latest_stable`, que o `ui_reader` não lê: só tem SELECT em gold, ml e live)
        rows = self._q(self.serving, "SELECT release, day FROM gold.release_status LIMIT 1")
        if not rows:
            return {"release": None, "day": None}
        day = rows[0]["day"]
        return {"release": rows[0]["release"], "day": day.isoformat() if day else None}
