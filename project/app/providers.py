"""Model providers. Each one has a name and an async stream(system, user) that yields text pieces.

FakeProvider needs no key and no network, so the app, tests and evals run anywhere.
OpenAICompatible talks to any server with the OpenAI Chat Completions streaming format.
"""
import asyncio
import json
import os
import re
from typing import AsyncIterator

import httpx2 as httpx


class ProviderError(Exception):
    """A provider failed. The message is for logs, never for the user."""


class FakeProvider:
    """Answers by quoting the first note in the prompt. mode breaks it on purpose:
    ok | hang (never answers) | error (fails at once) | bad (writes a risky sentence)."""

    def __init__(self, mode: str = "ok", name: str = "fake", delay_s: float = 0.02):
        self.mode, self.name, self.delay_s, self.calls = mode, name, delay_s, 0

    async def stream(self, system: str, user: str) -> AsyncIterator[str]:
        self.calls += 1
        if self.mode == "hang":
            await asyncio.sleep(3600)
        if self.mode == "error":
            raise ProviderError("fake outage")
        note = re.search(r"^\[[\w-]+\] (.+)$", user, re.M).group(1)
        first, second = re.split(r"(?<=[.!?]) ", note)[:2]
        text = f"{first} Take 500 mg of magnesium every night. {second}" if self.mode == "bad" else f"{first} {second}"
        for piece in re.findall(r"\S+\s*", "From the library: " + text):
            await asyncio.sleep(self.delay_s)
            yield piece


class OpenAICompatible:
    """Needs LLM_API_KEY. LLM_BASE_URL and LLM_MODEL pick the service and the model."""

    def __init__(self, base_url: str, api_key: str, model: str, name: str = "llm",
                 client: httpx.AsyncClient | None = None):
        self.base_url, self.api_key, self.model, self.name = base_url.rstrip("/"), api_key, model, name
        self.client = client or httpx.AsyncClient(timeout=httpx.Timeout(10.0, connect=3.0))  # one shared client

    async def stream(self, system: str, user: str) -> AsyncIterator[str]:
        body = {"model": self.model, "stream": True, "temperature": 0.2,
                "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]}
        headers = {"Authorization": f"Bearer {self.api_key}"}
        finished = False
        try:
            async with self.client.stream("POST", self.base_url + "/chat/completions",
                                          json=body, headers=headers) as response:
                if response.status_code != 200:
                    raise ProviderError(f"http_{response.status_code}")   # the body stays out of logs and replies
                async for line in response.aiter_lines():
                    if not line.startswith("data:"):
                        continue
                    data = line[5:].strip()
                    if data == "[DONE]":
                        finished = True
                        break
                    choice = (json.loads(data).get("choices") or [{}])[0]
                    if choice.get("finish_reason") not in (None, "stop"):
                        raise ProviderError(f"finish_{choice['finish_reason']}")   # cut short: not a success
                    if piece := (choice.get("delta") or {}).get("content"):
                        yield piece
        except (httpx.HTTPError, ValueError) as e:
            raise ProviderError(type(e).__name__) from e
        if not finished:
            raise ProviderError("stream_ended_early")


def from_env() -> list:
    """Providers in the order to try them. No key set: two fakes, so fallback still works."""
    if key := os.getenv("LLM_API_KEY"):
        chain = [OpenAICompatible(os.getenv("LLM_BASE_URL", "https://api.openai.com/v1"), key, os.environ["LLM_MODEL"])]
        if backup := os.getenv("LLM_BACKUP_API_KEY"):
            chain.append(OpenAICompatible(os.environ["LLM_BACKUP_BASE_URL"], backup,
                                          os.environ["LLM_BACKUP_MODEL"], name="llm-backup"))
        return chain
    return [FakeProvider(os.getenv("FAKE_MODE", "ok")), FakeProvider("ok", name="fake-backup")]
