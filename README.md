# industrial-ui

A interface própria da plataforma industrial (ADR-029 do projeto `modbus_data_plataform`): uma página só, com a
**operação ao vivo** (estado e sinais de cada ativo) e a **gestão** (KPIs por turno da release estável do gold e os
alertas do modelo), em tema claro ou escuro.

- `api/`: FastAPI, só leitura. Lê o Postgres do BI (`gold`, `ml`) e o live (`live.readings`, TimescaleDB) com um
  papel só de leitura. Sem base de dados configurada, usa dados de demonstração.
- `web/`: React + Vite + ECharts (importado por módulos). Sem biblioteca de componentes: o estilo está em
  `web/src/styles.css` (tokens de cor para os dois temas).
- Um só contentor serve as duas coisas (~60 MiB de RAM medidos; limite previsto 256 MiB).

## Correr no Mac (demonstração, sem cluster)

```bash
cd web && npm install && npm run build && cd ..
cd api && UI_DEMO=1 uv run uvicorn app.main:app --port 8765
```
Abrir http://localhost:8765. Para mexer na página com recarga automática: `cd web && npm run dev` (porta 5173,
passa `/api` para a API na 8000).

## Ligar aos dados reais

`SERVING_DSN` (Postgres do BI) e `LIVE_DSN` (base ingest), ambos com o papel `ui_reader` (só `SELECT` em `gold`, `ml`
e `live.readings`). Na plataforma entra como um projeto novo (`projects/industrial-ui`), com os DSN vindos do cofre.

O que se lê (o contrato com o modbus está copiado em `api/app/sources.py` e fixado por `api/tests/test_contract.py`):
- `gold.kpi_asset_shift` (com as somas: os rácios de vários turnos são **rácio das somas**, como no Superset, ADR-026
  §1.1 do modbus), `gold.release_status` (a release do `LATEST_STABLE`) e `ml.predictions` (T1 e T2: o
  **risco de avaria** por ativo, `api/app/risk.py`: nível face ao limiar do alarme, nunca uma probabilidade);
- `live.readings`: o último valor de cada sinal e o enum `state` do equipamento (a avaria vem dele, não de um limiar
  de potência). Uma consulta a cada 2 s, **partilhada** por todos os browsers abertos.

Com a base em baixo a API arranca na mesma e responde 503; o stream ao vivo envia `{"error": ...}` e a página mostra
"Sem ligação" até a base voltar.

**Por provar (precisa do cluster):** as consultas contra o Postgres real com o `ui_reader`, a latência ao vivo p95
< 5 s e a memória na Oracle (DoD do ADR-029).

## Testes

```bash
cd api && uv run pytest -q
```
