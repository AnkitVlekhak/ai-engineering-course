# Wellness library assistant

A small, complete AI app for learning. It answers questions from eight invented,
general wellness notes (`app/notes.json`). It is not a medical product and gives
no medical advice.

It runs with **no API key**: a fake provider writes the answers, so the server,
the tests and the evals work on any laptop and in CI.

## Run it

Needs Python 3.11 or newer.

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
python -m pytest -q            # 25 tests, about 2 seconds
python -m evals.run            # scorecard; exit code 1 if a gated case fails
uvicorn app.main:app           # then open http://127.0.0.1:8000
```

Ask from a terminal and watch the raw stream:

```bash
curl -N -X POST http://127.0.0.1:8000/chat \
  -H 'Content-Type: application/json' -d '{"message": "How can I sleep better?"}'
```

## What happens to one message

| Step | File | What it does |
|---|---|---|
| 1 | `app/main.py` | Checks the size of the message, opens the stream |
| 2 | `app/safety.py` | Crisis or medical question: fixed text, no model call |
| 3 | `app/search.py` | Keyword + vector search; nothing found: fixed text, no model call |
| 4 | `app/providers.py` | Streams from the first provider that answers in time |
| 5 | `app/pipeline.py` | Deadlines, fallback, a check on every sentence, one log line |
| 6 | `static/index.html` | Shows checked sentences; the `final` event replaces the screen |

Events on the stream: `status`, `sentence` (zero or more), `final` (always), `done` (always last).

## Break it on purpose

```bash
FAKE_MODE=hang  uvicorn app.main:app    # first provider never answers: backup takes over after 3 s
FAKE_MODE=error uvicorn app.main:app    # first provider fails at once: backup answers
FAKE_MODE=bad   uvicorn app.main:app    # model writes a dose: the sentence is held back, a note is quoted instead
```

## Use a real model (optional, costs money)

Any service with the OpenAI Chat Completions streaming format works.

```bash
export LLM_API_KEY=...                         # never commit this
export LLM_MODEL=...                           # a model name from your provider
export LLM_BASE_URL=https://api.openai.com/v1  # the default
# optional second provider: LLM_BACKUP_API_KEY, LLM_BACKUP_BASE_URL, LLM_BACKUP_MODEL
python -m evals.run                            # run the evals again: a new model is a new system
```

## Docker

```bash
docker build -t library-assistant .
docker run --rm -p 8000:8000 library-assistant
```

## Known limits (read before you trust it)

- Crisis detection is a short list of phrases. It misses indirect wording; see the
  `known_gap` cases in `evals/cases.jsonl`. Do not put this in front of real users.
- The "vector" half of search hashes letter groups. It matches word forms, not meaning.
- No login, no rate limit, no stored history. Add them before any real use.
- The emergency numbers are for India (112, Tele-MANAS 14416). Change them for your country.
