"""HTTP layer: one streaming endpoint, a health check and the static page. Run: uvicorn app.main:app"""
import json
import logging
from contextlib import aclosing
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .pipeline import respond
from .providers import from_env
from .search import Index

logging.basicConfig(level=logging.INFO, format="%(message)s")
app = FastAPI(title="Wellness library assistant")
index = Index.load()
providers = from_env()


class ChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=500)


@app.get("/health")
async def health() -> dict:
    return {"status": "ok", "notes": len(index.notes), "providers": [p.name for p in providers]}


@app.post("/chat")
async def chat(body: ChatIn) -> StreamingResponse:
    async def events():
        async with aclosing(respond(body.message, index, providers)) as stream:   # closes it if the user leaves
            async for event, data in stream:
                yield f"event: {event}\ndata: {json.dumps(data)}\n\n"

    return StreamingResponse(events(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


app.mount("/", StaticFiles(directory=Path(__file__).parent.parent / "static", html=True), name="static")
