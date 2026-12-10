"""De onde vêm os dados: o Postgres real (só leitura) ou uma demonstração gerada aqui, para desenvolver sem cluster.

As duas fontes devolvem exatamente as mesmas formas (dicionários simples, prontos para JSON), por isso a página não
sabe nem quer saber qual está a usar. A real lê:
  - SERVING_DSN: o Postgres do BI. `gold.kpi_asset_shift` (KPIs por turno da release estável) e `ml.predictions`.
  - LIVE_DSN: a base ingest. `live.readings` (TimescaleDB, as leituras dos últimos 7 dias).
Ambas com um papel só de leitura (`ui_reader`), nunca a chave de outro componente.
"""
from __future__ import annotations

import math
import random
import time
from datetime import date, datetime, timedelta, timezone

# Os ativos e os sinais que a página mostra (os mesmos nomes do simulador e do gold do modbus).
ASSETS = {
    "PUMP-01": {"type": "pump", "label": "Bomba de água", "tags": {
        "flow_rate": ("m³/h", 42.0), "outlet_pressure": ("bar", 6.2), "inlet_pressure": ("bar", 1.1),
        "power_kw": ("kW", 11.5), "vibration": ("mm/s", 2.1)}},
    "MOTOR-01": {"type": "motor", "label": "Motor do transportador", "tags": {
        "speed_rpm": ("rpm", 1480.0), "torque": ("N·m", 95.0), "power_kw": ("kW", 15.2),
        "temperature": ("°C", 61.0), "vibration": ("mm/s", 1.6)}},
    "CHILLER-01": {"type": "chiller", "label": "Chiller", "tags": {
        "chw_flow": ("m³/h", 18.0), "inlet_temp": ("°C", 12.0), "outlet_temp": ("°C", 7.0),
        "power_kw": ("kW", 22.0)}},
}
SHIFTS = ("A", "B", "C")


def catalog() -> dict:
    """Ativos, sinais e unidades: a página monta-se a partir disto."""
    return {a: {"type": m["type"], "label": m["label"], "nominal_kw": m["tags"]["power_kw"][1] * 1.3,
                "tags": {t: {"unit": u, "typical": base} for t, (u, base) in m["tags"].items()}}
            for a, m in ASSETS.items()}


# O plano de turnos do simulador (ot/simulator/src/simulator/plan.yaml do modbus): A 06h, B 14h, C 22h.
SHIFT_PLAN = [{"name": "A", "start": "06:00"}, {"name": "B", "start": "14:00"}, {"name": "C", "start": "22:00"}]


class DemoSource:
    """Dados inventados mas plausíveis (ondas lentas + ruído + uma avaria de vez em quando). Determinista por dia."""

    name = "demo"

    def live(self) -> list[dict]:
        now = time.time()
        out = []
        for a, m in ASSETS.items():
            down = a == "MOTOR-01" and int(now // 600) % 9 == 0          # 10 min parado de hora e meia em hora e meia
            for t, (_, base) in m["tags"].items():
                wave = math.sin(now / 90 + hash((a, t)) % 7) * 0.04 + math.sin(now / 13) * 0.01
                v = 0.0 if down and t in ("speed_rpm", "torque", "power_kw") else base * (1 + wave + random.gauss(0, 0.01))
                out.append({"asset": a, "tag": t, "time": now, "value": round(v, 3)})
        return out

    def state(self) -> dict[str, str]:
        now = time.time()
        return {a: ("stopped" if a == "MOTOR-01" and int(now // 600) % 9 == 0 else "run") for a in ASSETS}

    def kpis(self, days: int) -> list[dict]:
        rows = []
        today = datetime.now(timezone.utc).date()
        for d in range(days, 0, -1):
            day = today - timedelta(days=d)
            rnd = random.Random(day.toordinal())
            for s in SHIFTS:
                for a, m in ASSETS.items():
                    avail = min(1.0, max(0.55, rnd.gauss(0.93, 0.05)))
                    energy = m["tags"]["power_kw"][1] * 8 * avail * rnd.uniform(0.95, 1.05)
                    volume = 42.0 * 8 * avail * rnd.uniform(0.97, 1.03) if a == "PUMP-01" else None
                    failures = rnd.choice((0, 0, 0, 0, 1))
                    rows.append({
                        "production_date": day.isoformat(), "shift": s, "asset_id": a,
                        "availability": round(avail, 4), "energy_kwh": round(energy, 2),
                        "volume_m3": round(volume, 1) if volume else None,
                        "kwh_per_m3": round(energy / volume, 4) if volume else None,
                        "failures": failures, "mtbf_h": round(8 * avail / failures, 2) if failures else None,
                        "coverage": round(rnd.uniform(0.985, 1.0), 4),
                        "efficiency": round(rnd.uniform(0.62, 0.74), 3) if m["type"] in ("pump", "motor") else None,
                        "cop": round(rnd.uniform(3.6, 4.4), 2) if m["type"] == "chiller" else None,
                    })
        return rows

    def predictions(self) -> list[dict]:
        now = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
        rnd = random.Random(now.toordinal())
        out = []
        for a in ASSETS:
            for h in range(24):
                score = max(0.0, rnd.gauss(0.25, 0.12)) + (0.5 if a == "PUMP-01" and h < 3 else 0)
                out.append({"asset_id": a, "hour_utc": (now - timedelta(hours=h)).isoformat(), "task": "T1",
                            "score": round(score, 3), "threshold": 0.6, "alarm": score > 0.6})
        return out

    def release(self) -> dict:
        y = date.today() - timedelta(days=1)
        return {"release": f"gold-v1.0.0_{y:%Y%m%d}0240", "day": y.isoformat(), "frozen": False}


class PostgresSource:
    """O Postgres real, só leitura. Pools pequenos: a página faz poucas perguntas e baratas."""

    name = "postgres"

    def __init__(self, serving_dsn: str, live_dsn: str):
        from psycopg.rows import dict_row
        from psycopg_pool import ConnectionPool
        kw = {"row_factory": dict_row, "autocommit": True}
        self.serving = ConnectionPool(serving_dsn, min_size=1, max_size=3, kwargs=kw, open=True)
        self.live_db = ConnectionPool(live_dsn, min_size=1, max_size=3, kwargs=kw, open=True)

    def _q(self, pool, sql: str, *args) -> list[dict]:
        with pool.connection() as c:
            return c.execute(sql, args).fetchall()

    def live(self) -> list[dict]:
        rows = self._q(self.live_db, """
            SELECT DISTINCT ON (asset, tag) asset, tag, extract(epoch FROM time)::float AS time, value
            FROM live.readings WHERE time > now() - interval '2 minutes' ORDER BY asset, tag, time DESC""")
        return rows

    def state(self) -> dict[str, str]:
        # "a trabalhar" = potência acima de 5 % da nominal no último valor; sem leitura recente = sem dados
        last = {(r["asset"], r["tag"]): r for r in self.live()}
        out = {}
        for a, m in ASSETS.items():
            r = last.get((a, "power_kw"))
            if r is None or r["value"] is None or time.time() - r["time"] > 60:
                out[a] = "no_data"
            else:
                out[a] = "run" if r["value"] > 0.05 * m["tags"]["power_kw"][1] else "stopped"
        return out

    def kpis(self, days: int) -> list[dict]:
        rows = self._q(self.serving, """
            SELECT production_date::text, shift, asset_id, availability, energy_kwh, volume_m3, kwh_per_m3,
                   failures, mtbf_h, coverage, efficiency, cop
            FROM gold.kpi_asset_shift WHERE production_date >= current_date - %s::int
            ORDER BY production_date, shift, asset_id""", days)
        return [{k: (float(v) if hasattr(v, "is_finite") else v) for k, v in r.items()} for r in rows]

    def predictions(self) -> list[dict]:
        rows = self._q(self.serving, """
            SELECT asset_id, hour_utc, task, score, threshold, alarm FROM ml.predictions
            WHERE hour_utc > now() - interval '24 hours' AND task = 'T1' ORDER BY hour_utc DESC""")
        return [{**r, "hour_utc": r["hour_utc"].isoformat()} for r in rows]

    def release(self) -> dict:
        rows = self._q(self.serving, "SELECT release FROM gold.latest_stable LIMIT 1")
        return {"release": rows[0]["release"] if rows else None}
