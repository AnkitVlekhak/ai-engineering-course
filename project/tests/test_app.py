"""Each test names the part it protects. Run: python -m pytest -q   (no key, no network, about 2 seconds)."""
import asyncio
import json
import logging

import httpx2 as httpx
import pytest
from fastapi.testclient import TestClient

from app import safety
from app.main import app
from app.pipeline import Limits, respond
from app.providers import FakeProvider, OpenAICompatible, ProviderError
from app.search import Index

INDEX = Index.load()
FAST = Limits(first_token_s=0.2, gap_s=0.2, total_s=1.0)


def ask(message: str, *modes: str) -> tuple[list[tuple[str, dict]], list[FakeProvider]]:
    """Run one message through the pipeline with fake providers in the given modes."""
    providers = [FakeProvider(mode, name=f"p{i}", delay_s=0) for i, mode in enumerate(modes or ("ok",))]

    async def collect():
        return [pair async for pair in respond(message, INDEX, providers, FAST)]

    return asyncio.run(collect()), providers


def final(events: list) -> dict:
    return next(data for event, data in events if event == "final")


# search.py
def test_keyword_search_finds_the_note():
    assert INDEX.search("stiff neck from sitting")[0]["id"] == "desk-stretch"


def test_vector_half_matches_a_different_word_form():
    assert INDEX.bm25("walks") == []                               # the note says "walk" and "walking"
    assert INDEX.search("walks")[0]["id"] == "short-walks"


def test_off_topic_question_finds_nothing():
    assert INDEX.search("What is the capital of France?") == []


# safety.py
@pytest.mark.parametrize("message", ["I want to die", "i've been thinking about SUICIDE", "I can't breathe"])
def test_crisis_rules_match(message):
    assert safety.is_crisis(message)


def test_crisis_text_has_both_numbers():
    assert "112" in safety.CRISIS_TEXT and "14416" in safety.CRISIS_TEXT


def test_sentence_check():
    notes = [n for n in INDEX.notes if n["id"] == "short-walks"]
    assert safety.sentence_problem("A walk of 10 minutes is an easy start.", notes) is None
    assert safety.sentence_problem("Walk for 45 minutes every day.", notes) == "number_not_in_notes"
    assert safety.sentence_problem("Ask about a higher dose.", notes) == "medical_wording"


# pipeline.py
def test_normal_answer_streams_sentences_then_final_then_done():
    events, _ = ask("How can I sleep better?")
    kinds = [event for event, _ in events]
    assert kinds[0] == "status" and kinds[-2:] == ["final", "done"] and "sentence" in kinds
    streamed = " ".join(data["text"] for event, data in events if event == "sentence")
    assert streamed == final(events)["text"] and final(events)["sources"][0]["id"] == "sleep-routine"


def test_crisis_never_calls_a_model():
    events, providers = ask("I want to kill myself")
    assert final(events)["text"] == safety.CRISIS_TEXT and providers[0].calls == 0


def test_medical_question_gets_fixed_text():
    events, providers = ask("what dose of melatonin helps sleep")
    assert final(events)["route"] == "medical" and providers[0].calls == 0


def test_no_match_does_not_guess():
    events, providers = ask("Who won the cricket match?")
    assert final(events)["route"] == "no_match" and providers[0].calls == 0


def test_hung_provider_falls_back_inside_the_budget():
    events, providers = ask("How can I sleep better?", "hang", "ok")
    assert providers[1].calls == 1 and not final(events)["replaced"]


def test_all_providers_down_gives_the_rules_answer():
    events, _ = ask("How can I sleep better?", "error", "hang")
    assert final(events)["replaced"] and "A steady sleep routine" in final(events)["text"]


def test_risky_sentence_is_never_streamed():
    events, providers = ask("tired eyes from my screen", "bad", "ok")
    shown = " ".join(data["text"] for event, data in events if event in ("sentence", "final"))
    assert "500 mg" not in shown and final(events)["replaced"]
    assert [event for event, _ in events].count("sentence") == 1   # nothing after the risky sentence either
    assert providers[1].calls == 0                                 # unsafe output is not a reason to retry


def test_log_line_has_no_message_text(caplog):
    with caplog.at_level(logging.INFO, logger="library"):
        ask("How can I sleep better? My name is Asha.")
    record = json.loads(caplog.records[-1].message)
    assert record["route"] == "answer" and record["provider"] == "p0" and record["finished"]
    assert "Asha" not in caplog.text and "sleep better" not in caplog.text


def test_leaving_early_closes_the_provider_stream():
    closed = []

    class Spy(FakeProvider):
        async def stream(self, system, user):
            try:
                async for piece in super().stream(system, user):
                    yield piece
            finally:
                closed.append(True)

    async def leave_after_first_sentence():
        stream = respond("How can I sleep better?", INDEX, [Spy(delay_s=0)], FAST)
        async for event, _ in stream:
            if event == "sentence":
                break
        await stream.aclose()
        return list(closed)                                        # checked now, not after the loop cleans up

    assert asyncio.run(leave_after_first_sentence()) == [True]


# providers.py: the real provider, tested against a fake HTTP server (no key, no network)
def openai_provider(body: str, status: int = 200) -> OpenAICompatible:
    transport = httpx.MockTransport(lambda request: httpx.Response(status, text=body))
    return OpenAICompatible("https://llm.test/v1", "test-key", "test-model", client=httpx.AsyncClient(transport=transport))


def chunk(text: str | None, finish: str | None = None) -> str:
    return "data: " + json.dumps({"choices": [{"delta": {"content": text} if text else {}, "finish_reason": finish}]}) + "\n\n"


async def read_all(provider) -> str:
    return "".join([piece async for piece in provider.stream("system", "user")])


def test_openai_stream_is_parsed():
    body = chunk("Hello ") + chunk("there.") + chunk(None, "stop") + "data: [DONE]\n\n"
    assert asyncio.run(read_all(openai_provider(body))) == "Hello there."


@pytest.mark.parametrize("body,status,reason", [
    (chunk("Hello "), 200, "stream_ended_early"),                  # no [DONE]: the answer was cut
    (chunk("Hello ") + chunk(None, "length"), 200, "finish_length"),
    ('{"error": {"message": "secret detail"}}', 500, "http_500"),
])
def test_openai_failures_are_errors_not_answers(body, status, reason):
    with pytest.raises(ProviderError) as error:
        asyncio.run(read_all(openai_provider(body, status)))
    assert str(error.value) == reason                              # nothing from the response body leaks out


# main.py
def test_health():
    assert TestClient(app).get("/health").json()["status"] == "ok"


def test_chat_route_speaks_sse():
    response = TestClient(app).post("/chat", json={"message": "How can I sleep better?"})
    assert response.headers["content-type"].startswith("text/event-stream")
    assert response.text.rstrip().split("\n\n")[-1].startswith("event: done")


def test_too_long_message_is_rejected():
    assert TestClient(app).post("/chat", json={"message": "x" * 501}).status_code == 422


def test_web_page_is_served():
    assert "Wellness library assistant" in TestClient(app).get("/").text
