"""One request, start to finish. respond() yields (event, data) pairs; main.py turns them into SSE.

Order matters: safety rules first (no model call), then search, then the model with
deadlines, a check on every sentence, and a plain fallback answer if anything fails.
"""
import asyncio
import json
import logging
import re
import time
import uuid
from contextlib import aclosing
from dataclasses import dataclass
from typing import AsyncIterator

from . import safety
from .providers import ProviderError
from .search import Index

log = logging.getLogger("library")

SYSTEM = ("You are a library assistant for general wellness notes. Answer in 2 to 4 short sentences, "
          "using ONLY the notes given. Use no numbers that are not in the notes. Never give medical advice, "
          "doses or a diagnosis. If the notes do not answer the question, say so.")


@dataclass
class Limits:
    first_token_s: float = 3.0   # give up on a silent provider this fast...
    gap_s: float = 3.0           # ...or one that goes quiet mid-answer
    total_s: float = 10.0        # the whole answer, all providers together
    top_k: int = 2


class UnsafeOutput(Exception):
    pass


def build_prompt(question: str, notes: list[dict]) -> str:
    return "Notes:\n" + "\n".join(f"[{n['id']}] {n['text']}" for n in notes) + f"\n\nQuestion: {question}"


def rules_answer(notes: list[dict]) -> str:
    """No model needed: quote the best note. Less friendly, always available."""
    return f"I could not write a full answer just now. Here is the closest note, \"{notes[0]['title']}\": {notes[0]['text']}"


def checked(sentence: str, notes: list[dict]) -> str:
    if problem := safety.sentence_problem(sentence, notes):
        raise UnsafeOutput(problem)
    return sentence


async def checked_sentences(provider, prompt: str, notes: list[dict], limits: Limits, end: float) -> AsyncIterator[str]:
    """Stream from one provider. Yield only whole sentences that pass the check."""
    stream, buffer, wait = provider.stream(SYSTEM, prompt), "", limits.first_token_s
    try:
        while True:
            try:
                piece = await asyncio.wait_for(anext(stream), max(0.0, min(wait, end - time.monotonic())))
            except StopAsyncIteration:
                break
            buffer, wait = buffer + piece, limits.gap_s
            *complete, buffer = re.split(r"(?<=[.!?])\s+", buffer)
            for sentence in complete:
                yield checked(sentence, notes)
        if buffer.strip():
            yield checked(buffer.strip(), notes)       # the last sentence has no space after it
    finally:
        await stream.aclose()          # also runs when the user disconnects: stop paying for tokens


async def respond(message: str, index: Index, providers: list, limits: Limits = Limits()) -> AsyncIterator[tuple[str, dict]]:
    started = time.monotonic()
    rec = {"event": "chat", "id": uuid.uuid4().hex[:12], "route": "answer", "chars": len(message),
           "provider": None, "failures": [], "sources": [], "sentences": 0, "replaced": False, "finished": False}
    try:
        fixed = (("crisis", safety.CRISIS_TEXT) if safety.is_crisis(message) else
                 ("medical", safety.MEDICAL_TEXT) if safety.asks_medical(message) else None)
        notes = [] if fixed else index.search(message, limits.top_k)
        if not fixed and not notes:
            fixed = ("no_match", safety.NO_MATCH_TEXT)
        if fixed:
            rec["route"] = fixed[0]
            yield "final", {"text": fixed[1], "route": fixed[0], "sources": [], "replaced": False}
        else:
            rec["sources"] = [n["id"] for n in notes]
            yield "status", {"stage": "writing", "sources": rec["sources"]}
            prompt, sent, text = build_prompt(message, notes), [], None
            for provider in providers:
                try:
                    async with aclosing(checked_sentences(provider, prompt, notes, limits, started + limits.total_s)) as stream:
                        async for sentence in stream:
                            sent.append(sentence)
                            yield "sentence", {"text": sentence}
                    if not sent:
                        raise ProviderError("empty_answer")
                    text, rec["provider"] = " ".join(sent), provider.name
                    break
                except (ProviderError, TimeoutError, UnsafeOutput) as e:
                    rec["failures"].append(f"{provider.name}:{e if isinstance(e, (ProviderError, UnsafeOutput)) else 'timeout'}")
                    if sent or isinstance(e, UnsafeOutput):
                        break              # text is already on screen, or the model misbehaved: do not retry
            rec["replaced"], rec["sentences"] = text is None, len(sent)
            yield "final", {"text": text or rules_answer(notes), "route": "answer",
                            "sources": [{"id": n["id"], "title": n["title"]} for n in notes], "replaced": text is None}
        yield "done", {"id": rec["id"]}
        rec["finished"] = True
    finally:
        rec["ms"] = round((time.monotonic() - started) * 1000)
        log.info(json.dumps(rec))          # counts, ids and timings only: never the message or the answer
