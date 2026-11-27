"""Refresh BPL S6 regular-stage selection lists from the published music pages."""
from collections import Counter
from html import unescape
import json
from pathlib import Path
import re
from urllib.request import Request, urlopen

BASE = "https://p.eagate.573.jp/game/bpl/season6/"
PAGES = [
    ("IIDX", "2dx/about/music/reg/index.html", ""),
    ("SDVX", "sdvx/about/music/reg/megamix/index.html", ""),
    ("SDVX", "sdvx/about/music/reg/list/index.html", ""),
    *(("DDR", f"ddr/about/music/reg/{era}/index.html", era.upper())
      for era in ("classic", "white", "gold", "world", "popular")),
]
DIFFICULTY = {
    "IIDX": {"": "ANOTHER", "leg": "LEGGENDARIA"},
    "DDR": {"": "EXPERT", "ch": "CHALLENGE"},
    "SDVX": {k: k.upper() for k in ("nov", "adv", "exh", "mxm", "inf", "grv", "hvn", "vvd", "xcd")},
}
ROW = re.compile(r'<div class="cat">\s*<p>([^<]+)</p>\s*<p(?: class="([^"]+)")?>(.*?)</p>\s*</div>', re.S)


def read_catalog(game, url, era):
    with urlopen(Request(url, headers={"User-Agent": "BPL-S6-predictions/1.0"}), timeout=30) as response:
        page = response.read().decode("utf-8")
    menu = re.search(r'<div class="music-menu">(.*?)</div>', page, re.S)
    tabs = re.findall(r'<span>(.*?)</span>', menu[1]) if menu else [""]
    lists = re.findall(r'<ul id="list[^"]+">(.*?)</ul>', page, re.S)
    if len(tabs) != len(lists):
        raise ValueError(f"Theme layout changed in {url}")
    for tab, song_list in zip(tabs, lists):
        theme = " ".join(filter(None, (era, tab)))
        groups = re.findall(r'<li[^>]*>(.*?)</li>', song_list, re.S)
        # First sublist is the official ALL tab. Verify it agrees with level tabs.
        rows = ROW.findall(groups[0])
        filtered = [row for group in groups[1:] for row in ROW.findall(group)]
        if not rows or len(rows) != groups[0].count('class="cat"') or set(rows) != set(filtered):
            raise ValueError(f"Chart layout changed in {url}, {theme}")
        seen = set()
        for rating, style, title in rows:
            key = (rating, style, title)
            if key in seen:
                continue
            seen.add(key)
            yield {
                "title": unescape(title).strip(),
                "level": float(rating) if "." in rating else int(rating),
                "levelLabel": rating,
                "difficulty": DIFFICULTY[game][style],
                "theme": theme,
            }


def main():
    catalog = {"IIDX": [], "SDVX": [], "DDR": []}
    for game, path, era in PAGES:
        catalog[game].extend(read_catalog(game, BASE + path, era))
    destination = Path(__file__).resolve().parents[1] / "dist" / "catalog.js"
    data = json.dumps(catalog, ensure_ascii=False, separators=(",", ":"))
    temporary = destination.with_suffix(".tmp")
    temporary.write_text("window.BPL_CATALOG = " + data + ";\n", encoding="utf-8")
    temporary.replace(destination)
    for game, rows in catalog.items():
        print(game, len(rows), dict(Counter(row["theme"] for row in rows)))


if __name__ == "__main__":
    main()
