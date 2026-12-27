#!/usr/bin/env python3
"""Build the single-file course.
  python3 tools/build.py                 -> index.html (all chapters)
  python3 tools/build.py --only slug     -> build/slug.html (one chapter, for authors)
"""
import base64, json, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
only = sys.argv[sys.argv.index("--only") + 1] if "--only" in sys.argv else None
course = json.loads((SRC / "course.json").read_text())
problems, chapters, bodies, labs = [], [], [], []


def bad(slug, msg):
    problems.append(f"{slug}: {msg}")


for c in course["chapters"]:
    slug = c["slug"]
    if only and slug != only:
        continue
    hp, mp, lp = SRC / f"chapters/{slug}.html", SRC / f"meta/{slug}.json", SRC / f"labs/{slug}.js"
    if not (hp.exists() and mp.exists()):
        bad(slug, "missing chapter or meta file")
        continue
    body = hp.read_text()
    try:
        meta = json.loads(mp.read_text())
    except ValueError as e:
        bad(slug, f"meta JSON invalid: {e}")
        continue
    for k, t in dict(promise=str, minutes=int, outcomes=list, quiz=list, cards=list, links=list).items():
        if not isinstance(meta.get(k), t):
            bad(slug, f"meta.{k} missing or not {t.__name__}")
    for q in meta.get("quiz", []):
        if set(q) != {"q", "options", "answer", "why"} or not (0 <= q["answer"] < len(q["options"])):
            bad(slug, f"bad quiz item: {str(q)[:80]}")
    for x in meta.get("cards", []):
        if set(x) != {"term", "def"}:
            bad(slug, f"bad card: {str(x)[:80]}")
    for l in meta.get("links", []):
        if set(l) != {"title", "url", "type", "level", "why"} or not l["url"].startswith("https://"):
            bad(slug, f"bad link: {str(l)[:100]}")
        elif l["type"] not in "docs paper article video course book tool repo".split() or l["level"] not in ("beginner", "intermediate", "advanced"):
            bad(slug, f"bad link type/level: {l['url']}")
    for pat, why in [(r"<h1", "no <h1> in chapters"), (r"<(script|style|img|iframe|link)\b", "forbidden tag"), (r"\son\w+=", "inline event handler"),
                     (r"—", "em dash; rewrite the sentence"), (r"#[0-9a-fA-F]{6}\b", "hard-coded colour; use the classes")]:
        for m in re.finditer(pat, body):
            bad(slug, f"{why}: ...{body[max(0, m.start()-30):m.end()+30]!r}")
    for tag in "div p ul ol li table tr td th figure svg g pre code details summary section span b em a text h2 h3 h4".split():
        o, x = len(re.findall(rf"<{tag}(?=[\s>])[^>]*(?<!/)>", body)), len(re.findall(rf"</{tag}>", body))
        if o != x:
            bad(slug, f"<{tag}> opened {o} times, closed {x}")
    js = lp.read_text() if lp.exists() else ""
    if "</script" in js.lower():
        bad(slug, "lab contains </script")
    for name in re.findall(r'data-lab="([^"]+)"', body):
        if f"lab('{name}'" not in js and f'lab("{name}"' not in js:
            bad(slug, f"lab {name} not registered in labs/{slug}.js")
    chapters.append({**meta, **c})
    bodies.append(f'<article id="ch-{slug}" hidden>\n{body}\n</article>')
    if js:
        labs.append(js)

fonts = ""
for fam, f, st, w in [("Display", "display", "normal", "400 800"), ("Body", "body", "normal", "400 700"), ("Body", "bodyi", "italic", "400 700"), ("Mono", "mono", "normal", "400 700")]:
    b = base64.b64encode((SRC / f"fonts/{f}.woff2").read_bytes()).decode()
    fonts += f"@font-face{{font-family:{fam};font-style:{st};font-weight:{w};src:url(data:font/woff2;base64,{b}) format('woff2')}}\n"

data = json.dumps({"parts": course["parts"], "chapters": chapters, "partial": bool(only)}, ensure_ascii=False).replace("</", "<\\/")
labs.insert(0, (SRC / "labs/journey.js").read_text())
page = (SRC / "shell.html").read_text()
for k, v in {"/*FONTS*/": fonts, "/*CSS*/": (SRC / "style.css").read_text(), "<!--CHAPTERS-->": "\n".join(bodies), "/*DATA*/": data,
             "/*APP*/": (SRC / "app.js").read_text(), "<!--LABS-->": "\n".join(f"<script>\n{j}\n</script>" for j in labs)}.items():
    page = page.replace(k, v, 1)
out = ROOT / (f"build/{only}.html" if only else "index.html")
out.write_text(page)
print(f"{out} ({len(page)//1024} KB, {len(chapters)} chapters)")
print("\n".join(problems) or "build checks: OK")
sys.exit(bool(problems))
