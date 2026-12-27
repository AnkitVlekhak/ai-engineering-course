"""Hybrid search over a handful of notes: keyword (BM25) + fuzzy vector, joined by rank.

The vector half hashes character trigrams. It matches word forms ("asleep" ~ "sleep",
"walks" ~ "walk") but does NOT understand meaning. Swap it for a real
embedding model when you have one; the rest of the file stays the same.
"""
import json
import math
import re
from collections import Counter
from pathlib import Path

STOP = set("a an and are as at be can do for how i in is it me my of on or should so than that the "
           "to what when with you your about get have feel help much many some there this am not".split())
DIMS = 512
MIN_BM25 = 2.0         # one shared common word is not a match
MIN_COSINE = 0.36      # both floors were chosen by running evals/run.py, not by feel
RRF_K = 60             # the constant from the Reciprocal Rank Fusion paper


def words(text: str) -> list[str]:
    return [w for w in re.findall(r"[a-z0-9]+", text.lower()) if w not in STOP]


def vector(text: str) -> list[float]:
    v = [0.0] * DIMS
    for w in words(text):
        padded = f"#{w}#"
        for i in range(len(padded) - 2):
            v[sum(ord(c) * 31 ** n for n, c in enumerate(padded[i:i + 3])) % DIMS] += 1.0
    norm = math.sqrt(sum(x * x for x in v)) or 1.0
    return [x / norm for x in v]


class Index:
    def __init__(self, notes: list[dict]):
        self.notes = notes
        self.docs = [Counter(words(n["title"] + " " + n["text"])) for n in notes]
        self.vecs = [vector(n["title"] + " " + n["text"]) for n in notes]
        self.avg_len = sum(sum(d.values()) for d in self.docs) / len(self.docs)
        self.df = Counter(w for d in self.docs for w in d)

    @classmethod
    def load(cls, path: Path = Path(__file__).with_name("notes.json")) -> "Index":
        return cls(json.loads(path.read_text()))

    def bm25(self, query: str, k1: float = 1.5, b: float = 0.75) -> list[tuple[float, int]]:
        scored = []
        for i, doc in enumerate(self.docs):
            score, length = 0.0, sum(doc.values())
            for w in set(words(query)):
                if w in doc:
                    idf = math.log(1 + (len(self.docs) - self.df[w] + 0.5) / (self.df[w] + 0.5))
                    score += idf * doc[w] * (k1 + 1) / (doc[w] + k1 * (1 - b + b * length / self.avg_len))
            if score >= MIN_BM25:
                scored.append((score, i))
        return sorted(scored, reverse=True)

    def cosine(self, query: str) -> list[tuple[float, int]]:
        q = vector(query)
        scored = [(sum(a * b for a, b in zip(q, v)), i) for i, v in enumerate(self.vecs)]
        return sorted((s, i) for s, i in scored if s >= MIN_COSINE)[::-1]

    def search(self, query: str, k: int = 2) -> list[dict]:
        """Best notes first. An empty list means: nothing in the library fits."""
        fused: Counter = Counter()
        for ranking in (self.bm25(query), self.cosine(query)):
            for rank, (_, i) in enumerate(ranking, start=1):
                fused[i] += 1 / (RRF_K + rank)
        return [self.notes[i] for i, _ in fused.most_common(k)]
