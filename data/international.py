"""Rebuild Qatar 2022 tournament archive, separately from domestic training data."""
from datetime import datetime, timedelta, timezone
import hashlib
import json
import sys
from prepare import ROOT, download

if __name__ == "__main__":
    repo = "openfootball/worldcup.json"
    revision = sys.argv[1] if len(sys.argv) > 1 else download(
        f"https://api.github.com/repos/{repo}/commits/master")["sha"]
    source = f"https://raw.githubusercontent.com/{repo}/{revision}/2022/worldcup.json"
    rows = []
    for match in download(source)["matches"]:
        home, away, day = [match[k] for k in ("team1", "team2", "date")]
        stamp = datetime.fromisoformat(day + "T" + match["time"]).replace(tzinfo=timezone(timedelta(hours=3)))
        scores = match["score"]
        if isinstance(scores, list):
            scores = {"ft": scores}
        final = scores.get("et", scores["ft"])
        rows.append(dict(id="wc-" + hashlib.sha256(f"2022|{day}|{home}|{away}".encode()).hexdigest()[:15],
                         competition="FIFA World Cup", season="2022", home=home, away=away,
                         date=stamp.astimezone(timezone.utc).isoformat().replace("+00:00", "Z"),
                         hg=final[0], ag=final[1], round=match["round"], group=match.get("group"),
                         venue=match.get("ground"), score=scores,
                         events=[dict(team=team, **goal) for team, key in [(home, "goals1"), (away, "goals2")]
                                 for goal in match.get(key, [])]))
    if len(rows) != 64 or len({r["id"] for r in rows}) != 64:
        raise ValueError("Expected 64 distinct tournament fixtures")
    (ROOT / "international.json").write_text(json.dumps(sorted(rows, key=lambda r: r["date"]), ensure_ascii=False,
                                                        separators=(",", ":")), encoding="utf8")
    (ROOT / "international-source.json").write_text(json.dumps(dict(publisher="openfootball", url=source,
        revision=revision, license="CC0-1.0", retrievedAt=datetime.now(timezone.utc).isoformat(),
        records=len(rows)), indent=2), encoding="utf8")
