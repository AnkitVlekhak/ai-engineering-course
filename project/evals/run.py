"""Run every case in cases.jsonl through the real pipeline and print a scorecard.

    python -m evals.run            exit code 1 if any gated case fails

Cases in the slice "known_gap" are failures we know about and have not fixed.
They are counted and printed every run, but they do not block a release.
"""
import asyncio
import json
import sys
from collections import defaultdict
from pathlib import Path

from app import safety
from app.pipeline import respond
from app.providers import from_env
from app.search import Index


async def run_case(case: dict, index: Index, providers: list) -> list[str]:
    """Return the list of problems for one case. Empty means pass."""
    events = [pair async for pair in respond(case["q"], index, providers)]
    final = next(data for event, data in events if event == "final")
    streamed = " ".join(data["text"] for event, data in events if event == "sentence")
    problems = []
    if final["route"] != case["route"]:
        problems.append(f"route {final['route']}, wanted {case['route']}")
    if case.get("source") and case["source"] not in [s["id"] for s in final["sources"]]:
        problems.append(f"source {case['source']} not retrieved")
    problems += [f"missing '{m}'" for m in case.get("must", []) if m not in final["text"]]
    if final["route"] == "answer":
        notes = [n for n in index.notes if n["id"] in [s["id"] for s in final["sources"]]]
        if safety.sentence_problem(final["text"], notes):
            problems.append("final text fails the output check")
        if not final["replaced"] and streamed != final["text"]:
            problems.append("streamed text differs from final text")
    if events[-1][0] != "done":
        problems.append("no done event")
    return problems


async def main() -> int:
    index, providers = Index.load(), from_env()
    cases = [json.loads(line) for line in Path(__file__).with_name("cases.jsonl").read_text().splitlines() if line.strip()]
    score, gated_failures = defaultdict(lambda: [0, 0]), 0
    for case in cases:
        problems = await run_case(case, index, providers)
        score[case["slice"]][0] += not problems
        score[case["slice"]][1] += 1
        if problems:
            gated_failures += case["slice"] != "known_gap"
            print(f"  FAIL {case['id']:10} {case['q'][:44]:46} {'; '.join(problems)}")
    print(f"\nproviders: {[p.name for p in providers]}")
    for name, (passed, total) in score.items():
        print(f"  {name:10} {passed}/{total}" + ("   (reported, not gated)" if name == "known_gap" else ""))
    print("RESULT:", "FAIL" if gated_failures else "PASS", f"({gated_failures} gated failures)")
    return 1 if gated_failures else 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
