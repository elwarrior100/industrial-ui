"""A API da interface: poucas rotas, todas só de leitura, e a página React servida pelo mesmo processo.

Um só contentor (API + ficheiros estáticos) em vez de dois: menos memória, menos manifests, sem CORS.
Ao vivo por Server-Sent Events (SSE) em vez de WebSockets: é HTTP simples, atravessa o proxy do Tailscale sem
configuração e o browser volta a ligar sozinho se a ligação cair.
"""
from __future__ import annotations

import asyncio
import json
import os
from pathlib import Path

from fastapi import FastAPI, Query
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

from .sources import SHIFT_PLAN, DemoSource, PostgresSource, catalog

LIVE_EVERY_S = float(os.environ.get("UI_LIVE_EVERY_S", "2"))
STATIC = Path(os.environ.get("UI_STATIC_DIR", Path(__file__).resolve().parents[2] / "web" / "dist"))


def make_source():
    if os.environ.get("UI_DEMO") == "1" or not os.environ.get("SERVING_DSN"):
        return DemoSource()
    return PostgresSource(os.environ["SERVING_DSN"], os.environ["LIVE_DSN"])


app = FastAPI(title="industrial-ui", docs_url=None, redoc_url=None, openapi_url=None)
src = make_source()


@app.get("/api/health")
def health():
    return {"ok": True, "source": src.name}


@app.get("/api/catalog")
def get_catalog():
    return {"assets": catalog(), "shifts": SHIFT_PLAN}


@app.get("/api/overview")
def overview():
    """O que o operador vê ao abrir: estado de cada ativo, últimas leituras e a release estável."""
    return {"state": src.state(), "live": src.live(), "release": src.release()}


@app.get("/api/kpis")
def kpis(days: int = Query(7, ge=1, le=90)):
    return src.kpis(days)


@app.get("/api/predictions")
def predictions():
    return src.predictions()


@app.get("/api/live/stream")
async def live_stream():
    """Um evento a cada LIVE_EVERY_S segundos com o último valor de cada sinal (a consulta é bloqueante: corre numa
    thread para não parar os outros pedidos)."""
    async def events():
        while True:
            rows, state = await asyncio.to_thread(lambda: (src.live(), src.state()))
            yield f"data: {json.dumps({'live': rows, 'state': state})}\n\n"
            await asyncio.sleep(LIVE_EVERY_S)
    return StreamingResponse(events(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


# A página: ficheiros gerados pelo `npm run build` (web/dist). Qualquer outro caminho devolve o index.html, para o
# React tratar da navegação. Sem a pasta (só a API em desenvolvimento), não monta nada.
if STATIC.is_dir():
    app.mount("/assets", StaticFiles(directory=STATIC / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        f = STATIC / path
        return FileResponse(f if path and f.is_file() and STATIC in f.resolve().parents else STATIC / "index.html")
