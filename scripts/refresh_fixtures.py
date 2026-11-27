"""Update the public regular-stage fixture snapshot. Run with Python 3 and curl."""
import csv
import html
import json
import re
import subprocess
from datetime import date
from pathlib import Path
from urllib.parse import urljoin

BASE = "https://p.eagate.573.jp/game/bpl/season6/"
OUTPUT = Path(__file__).resolve().parents[1] / "dist" / "fixtures.js"
GAME_NAMES = {"2dx": "IIDX", "sdvx": "SDVX", "ddr": "DDR"}


def fetch(url):
    return subprocess.check_output(["curl", "--fail", "--location", "--silent", "--show-error",
                                    "--retry", "2", "--max-time", "45", url]).decode("utf-8")


def label(source):
    return " ".join(html.unescape(re.sub(r"<[^>]+>", " ", source)).split())


def rosters(schedule):
    teams = {}
    rosters_by_game = {game: {} for game in GAME_NAMES.values()}
    # Only the team directory in the schedule page contains the roster. Never read match lineups.
    for code, game, name, members in re.findall(
        r'<div class="team-(\w+)">\s*<div><a href="/game/bpl/season6/(2dx|sdvx|ddr)/team/[^"]+"[^>]*title="([^"]+)"[^>]*>.*?</div>\s*<ul>(.*?)</ul>',
        schedule, re.S,
    ):
        players = [label(p) for p in re.findall(r'<li><a[^>]+>(.*?)</a></li>', members, re.S)]
        if len(set(players)) != 4:
            raise ValueError(f"Unexpected roster for {name}/{game}")
        teams[code] = name
        rosters_by_game[GAME_NAMES[game]][name] = players
    if len(teams) != 7 or any(len(roster) != 7 for roster in rosters_by_game.values()):
        raise ValueError("Incomplete team directory")
    return teams, rosters_by_game


def level_ranges(number):
    # Season 6 regular-stage level bands, from {2dx,sdvx,ddr}/about/regulation.html.
    return {
        "IIDX": [(8, 10), (11, 11), (11, 11) if number <= 14 else (12, 12), (12, 12)],
        "DDR": [(13, 14) if number <= 7 else (14, 15),
                (17, 18) if 8 <= number <= 14 else (16, 17),
                (15, 16) if number <= 7 else (16, 17) if number <= 14 else (17, 18)],
        "SDVX": [(17, 18.4) if number <= 14 else (17.5, 18.9),
                 (17, 17.5) if number <= 14 else (18, 18.4),
                 (18, 18.4) if number <= 7 else (18.5, 18.9) if number <= 14 else (19, 19.7)],
    }


def apply_themes(matches, page):
    sections = re.split(r'<div class="tab-inner (ddr|sdvx|iidx) [^"]+">', page)
    if len(sections) != 7:
        raise ValueError("Game tabs missing")
    for name, section in zip(sections[1::2], sections[2::2]):
        rows = matches[name.upper()]
        cards = re.findall(r'<ul class="card battle(\d+)">(.*?)</ul>', section, re.S)
        if len(cards) != len(rows):
            raise ValueError(f"Unexpected {name} match count")
        for index, card in cards:
            theme = label(re.findall(r'<li(?:\s[^>]*)?>(.*?)</li>', card, re.S)[-1])
            if not theme:
                continue
            if name == "sdvx" and index == "1":
                if theme not in list("12345678"):
                    raise ValueError("Invalid MEGAMIX group")
                theme = "区分" + theme
            rows[int(index)-1]["theme"] = theme


def refresh():
    schedule = fetch(urljoin(BASE, "schedule/index.html"))
    teams, roster = rosters(schedule)
    # Full-season theme tables supplied as three schedule images.
    with Path(__file__).with_name("regular_themes.csv").open(encoding="utf-8", newline="") as file:
        themes = {int(row["number"]): row for row in csv.DictReader(file)}
    fixtures = []
    for date_cell, classes, link, game_cell in re.findall(
        r'<p class="date"[^>]*>(.*?)</p>\s*<a class="(game[^"]*)"[^>]*href="([^"]*?/regular/[^"]+)"[^>]*>(.*?)</a>',
        schedule, re.S,
    ):
        match_number = re.search(r'第(\d+)試合', game_cell)
        month_day = re.search(r'<span>(\d+)</span>月<span>(\d+)</span>日', date_cell)
        home, away = re.findall(r'<p class="team-(\w+)">', game_cell)
        number = int(match_number.group(1))
        month, day = map(int, month_day.groups())
        broadcast = date(2026 if month >= 11 else 2027, month, day)
        matches = {game: [dict(theme=themes[number][f"{game.lower()}{i}"], min=low, max=high)
                          for i, (low, high) in enumerate(bands, 1)]
                   for game, bands in level_ranges(number).items()}
        source = urljoin(BASE, link)
        published = "none" not in classes.split()
        if published:
            apply_themes(matches, fetch(source))
        fixtures.append(dict(number=number, date=broadcast.isoformat(), teams=[teams[home], teams[away]],
                             matches=matches, source=source if published else urljoin(BASE, "schedule/index.html")))
    if [f["number"] for f in fixtures] != list(range(1, 22)):
        raise ValueError("Incomplete official schedule")
    if len({tuple(sorted(f["teams"])) for f in fixtures}) != 21:
        raise ValueError("Unexpected regular-stage pairing")
    source = "// Regular-stage schedule, rosters and match conditions. Generated by refresh_fixtures.py.\n"
    source += "window.BPL_ROSTERS = " + json.dumps(roster, ensure_ascii=False, indent=2) + ";\n"
    source += "window.BPL_FIXTURES = " + json.dumps(fixtures, ensure_ascii=False, indent=2) + ";\n"
    tmp = OUTPUT.with_suffix(".tmp")
    tmp.write_text(source, encoding="utf-8")
    tmp.replace(OUTPUT)


if __name__ == "__main__":
    refresh()
