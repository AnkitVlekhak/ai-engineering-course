#!/usr/bin/env python3
"""Check outside links: python3 tools/links.py [slug ...]   Prints status, final URL and page title."""
import html, json, pathlib, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

SRC = pathlib.Path(__file__).resolve().parent.parent / "src"
slugs = sys.argv[1:] or [p.stem for p in sorted((SRC / "meta").glob("*.json"))]
urls = {}
for s in slugs:
    for l in json.loads((SRC / f"meta/{s}.json").read_text())["links"]:
        urls.setdefault(l["url"], []).append(s)
    for u in re.findall(r'href="(https://[^"]+)"', (SRC / f"chapters/{s}.html").read_text()):
        urls.setdefault(html.unescape(u), []).append(s)
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"


def check(u):
    target = u
    if "youtube.com/watch" in u or "youtu.be/" in u:
        target = "https://www.youtube.com/oembed?format=json&url=" + u
    r = subprocess.run(["curl", "-sL", "--compressed", "-m", "15", "-A", UA, "-w", "\n@@%{http_code} %{url_effective}", target], capture_output=True)
    t = r.stdout.decode("utf-8", "replace")
    body, _, tail = t.rpartition("\n@@")
    code, _, final = tail.partition(" ")
    m = re.search(r'"title":"([^"]*)"', body) if "oembed" in target else re.search(r"<title[^>]*>(.*?)</title>", body, re.S | re.I)
    return u, code or "000", final, html.unescape(re.sub(r"\s+", " ", m.group(1)).strip())[:90] if m else ""


n = 0
with ThreadPoolExecutor(16) as ex:
    for u, code, final, title in ex.map(check, urls):
        ok = code == "200"
        n += not ok
        moved = f"  -> {final}" if ok and final.rstrip("/") != u.rstrip("/") and "oembed" not in final else ""
        print(f"{'OK ' if ok else 'BAD'} {code} {u}{moved}  [{title}]  {','.join(sorted(set(urls[u])))}")
print(f"{len(urls)} links, {n} need a look (403/429 can mean the site blocks scripts, not that the page is gone)")
