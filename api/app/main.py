"""A API da interface: poucas rotas, todas só de leitura, e a página React servida pelo mesmo processo.

Um só contentor (API + ficheiros estáticos) em vez de dois: menos memória, menos manifests, sem CORS.
Ao vivo por Server-Sent Events (SSE) em vez de WebSockets: é HTTP simples, atravessa o proxy do Tailscale sem
configuração e o browser volta a ligar sozinho se a ligação cair.

A leitura ao vivo é **partilhada**: uma consulta à base a cada intervalo, por muitos browsers que estejam abertos
(`Snapshot`). Sem isto, cada separador aberto (a sala de controlo, um telemóvel, um portátil) era mais uma consulta a
cada 2 s no Postgres da ingestão.
"""
from __future__ import annotations

import asyncio
from datetime import datetime, timezone
import json
import logging
import os
import threading
import time
from pathlib import Path

from fastapi import FastAPI, Query, Request
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

from .risk import build_risk
from .sources import SHIFT_PLAN, TIMEZONE, DemoSource, PostgresSource, SourceUnavailable, catalog

log = logging.getLogger("industrial-ui")

LIVE_EVERY_S = float(os.environ.get("UI_LIVE_EVERY_S", "2"))
STATIC = Path(os.environ.get("UI_STATIC_DIR", Path(__file__).resolve().parents[2] / "web" / "dist")).resolve()

# A página não carrega nada de fora: tudo do próprio servidor. `style-src 'unsafe-inline'` porque o React escreve
# estilos no atributo `style` (cores por ativo); `img-src data:` pelo ícone da página.
SECURITY_HEADERS = {
    "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; "
                               "script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY",
}


def make_source():
    if os.environ.get("UI_DEMO") == "1" or not os.environ.get("SERVING_DSN"):
        return DemoSource()
    return PostgresSource(os.environ["SERVING_DSN"], os.environ["LIVE_DSN"])


class Snapshot:
    """O último retrato ao vivo, partilhado por todos os pedidos durante `ttl` segundos (uma consulta por intervalo,
    seja qual for o número de browsers). Um erro da base também fica guardado durante o `ttl`: não se martela uma base
    em baixo."""

    def __init__(self, source, ttl: float, clock=time.monotonic):
        self.source, self.ttl, self.clock = source, ttl, clock
        self._lock = threading.Lock()
        self._at = float("-inf")
        self._value: dict | None = None
        self._error: str | None = None

    def get(self) -> dict:
        with self._lock:
            if self.clock() - self._at >= self.ttl:
                try:
                    live, state, alarm = self.source.snapshot()
                    self._value, self._error = {"live": live, "state": state, "alarm": alarm}, None
                except SourceUnavailable as error:
                    log.warning("leitura ao vivo falhou: %s", error)
                    self._error = str(error)
                self._at = self.clock()
            if self._error is not None:
                raise SourceUnavailable(self._error)
            return self._value


app = FastAPI(title="industrial-ui", docs_url=None, redoc_url=None, openapi_url=None)
# gzip: o JavaScript da página passa de ~770 KB para ~250 KB (pela Tailscale, a diferença vê-se). O Starlette não
# comprime o text/event-stream, por isso o fluxo ao vivo continua a sair evento a evento.
app.add_middleware(GZipMiddleware, minimum_size=1024)
src = make_source()
snap = Snapshot(src, ttl=max(0.5, LIVE_EVERY_S / 2))


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    for k, v in SECURITY_HEADERS.items():
        response.headers.setdefault(k, v)
    return response


@app.exception_handler(SourceUnavailable)
async def source_unavailable(_: Request, error: SourceUnavailable):
    return JSONResponse({"error": "base de dados indisponível", "detail": str(error)}, status_code=503)


@app.get("/api/health")
def health():
    """Vivo (não pergunta à base: um Postgres em baixo não deve fazer o Kubernetes reiniciar a interface)."""
    return {"ok": True, "source": src.name}


@app.get("/api/catalog")
def get_catalog():
    return {"assets": catalog(), "shifts": SHIFT_PLAN, "timezone": TIMEZONE}


@app.get("/api/overview")
def overview():
    """O que o operador vê ao abrir: estado de cada ativo, últimas leituras e a release estável."""
    return {**snap.get(), "release": src.release()}


@app.get("/api/kpis")
def kpis(days: int = Query(7, ge=1, le=90)):
    return src.kpis(days)


@app.get("/api/predictions")
def predictions():
    return src.predictions()


@app.get("/api/risk")
def risk():
    """O risco de avaria de cada ativo (app/risk.py): nível, tendência, as 24 h e a temperatura prevista."""
    now = datetime.now(timezone.utc)
    return {"assets": build_risk(src.ml_rows(), list(catalog()), now, src.faults()), "generated_at": now.isoformat(),
            "note": "modelo em validação ao vivo (Fase 8 do modbus): nível relativo ao limiar do alarme, não é uma probabilidade"}


@app.get("/api/live/stream")
async def live_stream():
    """Um evento a cada LIVE_EVERY_S segundos com o último valor de cada sinal, o estado e o alarme de cada ativo. Se a
    base falhar, o evento diz `error` (a página mostra "sem ligação") e a ligação continua: volta sozinha."""
    async def events():
        loop = asyncio.get_running_loop()
        while True:
            started = loop.time()
            try:
                msg = await asyncio.to_thread(snap.get)
            except SourceUnavailable as error:
                msg = {"error": str(error)}
            yield f"data: {json.dumps(msg)}\n\n"
            # desconta o tempo da consulta (~1,5 s na Oracle): sem isto os eventos vinham de 3,5 em 3,5 s (20-12)
            await asyncio.sleep(max(0.0, LIVE_EVERY_S - (loop.time() - started)))
    return StreamingResponse(events(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@app.api_route("/api/{rest:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"], include_in_schema=False)
def api_not_found(rest: str):
    """Um caminho da API que não existe é 404 em JSON, e não a página (o que esconderia um erro de digitação)."""
    return JSONResponse({"error": f"/api/{rest} não existe"}, status_code=404)


# A página: ficheiros gerados pelo `npm run build` (web/dist). Qualquer outro caminho devolve o index.html, para o
# React tratar da navegação. Sem a pasta (só a API em desenvolvimento), não monta nada.
if STATIC.is_dir():
    app.mount("/assets", StaticFiles(directory=STATIC / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        f = (STATIC / path).resolve()
        return FileResponse(f if path and f.is_file() and STATIC in f.parents else STATIC / "index.html")
