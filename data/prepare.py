"""Build the reproducible historical archive from openfootball's public-domain data."""
import hashlib
import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent
LEAGUES = {
    "en.1": ("Premier League", "Europe/London"),
    "es.1": ("La Liga", "Europe/Madrid"),
    "de.1": ("Bundesliga", "Europe/Berlin"),
    "it.1": ("Serie A", "Europe/Rome"),
    "fr.1": ("Ligue 1", "Europe/Paris"),
}


def download(url):
    for attempt in range(3):
        try:
            with urlopen(Request(url, headers={"User-Agent": "Football-IQ-archive"}), timeout=40) as response:
                return json.load(response)
        except OSError:
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)


def load_season(args):
    ref, year, code = args
    season = f"{year}-{str(year + 1)[-2:]}"
    url = f"https://raw.githubusercontent.com/openfootball/football.json/{ref}/{season}/{code}.json"
    raw = download(url)
    league, zone = LEAGUES[code]
    rows = []
    for item in raw["matches"]:
        raw_score = item.get("score") or {}
        score = raw_score.get("ft") if isinstance(raw_score, dict) else raw_score
        if not isinstance(score,list) or len(score)!=2 or not all(type(g) is int for g in score): continue
        if not score or not item.get("date"):
            continue
        day = item["date"]
        stamp = day
        if item.get("time"):
            local = datetime.fromisoformat(day + "T" + item["time"]).replace(tzinfo=ZoneInfo(zone))
            stamp = local.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
        home, away = item["team1"], item["team2"]
        key = hashlib.sha256(f"{code}|{season}|{day}|{home}|{away}".encode()).hexdigest()[:18]
        rows.append(dict(id=key, competition=league, season=season, home=home, away=away,
                         date=stamp, hg=score[0], ag=score[1], round=item.get("round", "")))
    return rows


def canonicalize(rows):
    """Unify observed historical spellings. Preserve provider names for stable match IDs."""
    aliases = {
        "Atlético Madrid": "Club Atlético de Madrid", "CD Alavés": "Deportivo Alavés",
        "Espanyol Barcelona": "RCD Espanyol de Barcelona", "RC Celta": "RC Celta de Vigo",
        "Rayo Vallecano": "Rayo Vallecano de Madrid", "Real Betis": "Real Betis Balompié",
        "Real Sociedad": "Real Sociedad de Fútbol", "Real Madrid": "Real Madrid CF",
        "Real Valladolid": "Real Valladolid CF", "Atalanta": "Atalanta BC", "Bologna FC": "Bologna FC 1909",
        "Inter": "FC Internazionale Milano", "Lazio Roma": "SS Lazio", "Sampdoria": "UC Sampdoria",
        "Sassuolo Calcio": "US Sassuolo Calcio", "Olympique Marseille": "Olympique de Marseille",
        "RC Lens": "Racing Club de Lens", "RC Strasbourg": "RC Strasbourg Alsace",
        "Stade Rennais": "Stade Rennais FC 1901", "1899 Hoffenheim": "TSG 1899 Hoffenheim",
        "Bayer Leverkusen": "Bayer 04 Leverkusen", "Bayern München": "FC Bayern München",
        "Bor. Mönchengladbach": "Borussia Mönchengladbach", "Werder Bremen": "SV Werder Bremen",
    }
    names = {r[k] for r in rows for k in ("home", "away")}
    aliases.update({name: name + " FC" for name in names if name + " FC" in names})
    for row in rows:
        for key in ("home", "away"):
            row[key] = aliases.get(row[key], row[key])


if __name__ == "__main__":
    ref = sys.argv[1] if len(sys.argv) > 1 else download(
        "https://api.github.com/repos/openfootball/football.json/commits/master")["sha"]
    with ThreadPoolExecutor(5) as pool:
        rows = sorted((m for season in pool.map(load_season, [
            (ref, year, code) for year in range(2018, 2025) for code in LEAGUES
        ]) for m in season), key=lambda m: (m["date"], m["id"]))
    if len(rows) != len({m["id"] for m in rows}):
        raise ValueError("Duplicate match identity in source")
    canonicalize(rows)
    (ROOT / "matches.json").write_text(json.dumps(rows, ensure_ascii=False, separators=(",", ":")), encoding="utf8")
    (ROOT / "source.json").write_text(json.dumps({
        "publisher": "openfootball", "url": "https://github.com/openfootball/football.json",
        "revision": ref, "license": "Public domain", "records": len(rows),
        "retrievedAt": datetime.now(timezone.utc).isoformat(), "through": rows[-1]["date"],
    }, indent=2), encoding="utf8")
    print(f"Archived {len(rows)} completed fixtures at {ref}")
