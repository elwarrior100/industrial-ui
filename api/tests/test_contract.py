"""O contrato com o modbus, copiado de propósito (ADR-029: sem dependência de código). Se um destes testes falhar
depois de uma mudança no modbus, atualiza-se a cópia em `app/sources.py` e aqui, com a fonte ao lado.

Fontes (repositório modbus_data_plataform):
- docs/register-map.md: os sinais de cada ativo e o enum `state` (§3.1 bomba/motor, §5.1 chiller);
- pipelines/src/gold/build.py, passo 9: as colunas de `kpi_asset_shift`;
- pipelines/src/gold/serving.py: as vistas do schema `gold` (`release_status`, uma por tabela do gold).
"""
from app.sources import ASSETS, KPI_COLUMNS, STATE_ENUM

# register-map.md (sinais numéricos que entram no live; device_clock fica de fora)
REGISTER_MAP = {
    "PUMP-01": {"outlet_pressure", "flow_rate", "motor_current", "bearing_temp", "vibration_rms", "run_hours", "state",
                "power_kw", "inlet_pressure", "alarm", "Connected"},
    "MOTOR-01": {"speed_rpm", "torque", "current", "winding_temp", "vibration_rms", "state", "power_kw", "alarm",
                 "Connected"},
    "CHILLER-01": {"inlet_temp", "outlet_temp", "power_kw", "state", "chw_flow", "ambient_temp", "Connected"},
}
# build.py: as colunas de kpi_asset_shift (SELECT * EXCLUDE (expected_hours) FROM kpi WHERE shift IS NOT NULL)
GOLD_KPI_SHIFT = {"production_date", "shift", "start_utc", "end_utc", "asset_id", "hours", "run_s", "fault_s",
                  "no_data_s", "planned_stop_s", "planned_with_data_s", "run_planned_s", "failures", "alarms",
                  "energy_kwh", "energy_s", "volume_m3", "useful_kwh", "useful_basis_kwh", "complete", "coverage",
                  "availability", "mtbf_h", "mttr_h", "alarms_per_24h_run", "kwh_per_m3", "efficiency", "cop"}


def test_every_signal_on_the_page_exists_in_the_register_map():
    assert set(ASSETS) == set(REGISTER_MAP)
    for asset, meta in ASSETS.items():
        assert set(meta["tags"]) <= REGISTER_MAP[asset], asset


def test_every_kpi_column_exists_in_the_gold():
    assert set(KPI_COLUMNS) <= GOLD_KPI_SHIFT


def test_the_state_enum_is_the_one_of_the_register_map():
    assert STATE_ENUM["pump"] == STATE_ENUM["motor"] == {0: "stopped", 1: "starting", 2: "run", 3: "fault",
                                                        4: "maintenance"}
    assert STATE_ENUM["chiller"] == {0: "stopped", 1: "standby", 2: "run", 3: "fault"}
    assert {m["type"] for m in ASSETS.values()} == set(STATE_ENUM)
