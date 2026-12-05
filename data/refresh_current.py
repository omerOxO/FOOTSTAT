"""Refresh completed league fixtures directly from ESPN using stable source team IDs."""
from prepare import ROOT,download
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime,timezone
import json
def main():
    now=datetime.now(timezone.utc);dest=ROOT.parent/".football-iq"/"live-history";dest.mkdir(parents=True,exist_ok=True)
    def fetch(args):
        league,year=args
        d=download(f"https://site.api.espn.com/apis/site/v2/sports/soccer/{league}/scoreboard?dates={year}&limit=1000")
        rows=[]
        for e in d["events"]:
            c=e["competitions"][0]
            if not c["status"]["type"]["completed"] or e["date"]>=now.isoformat():continue
            sides={s["homeAway"]:s for s in c["competitors"]};h,a=sides["home"],sides["away"]
            rows.append(dict(id=e["id"],competition=d["leagues"][0]["name"],season=str(e["season"]["year"]),round=c.get("notes",[{}])[0].get("headline","") if c.get("notes") else "",date=e["date"],home=h["team"]["displayName"],away=a["team"]["displayName"],hg=int(h["score"]),ag=int(a["score"])))
        return rows
    with ThreadPoolExecutor(3) as pool:rows={r["id"]:r for batch in pool.map(fetch,[(l,y) for y in range(now.year-6,now.year+1) for l in ["eng.1","esp.1","ger.1","ita.1","fra.1"]]) for r in batch}
    if len(rows)<1000:raise ValueError("Insufficient history")
    for name,value in [("matches",sorted(rows.values(),key=lambda r:r["date"])),("source",dict(provider="ESPN",fetchedAt=now.isoformat(),through=max(r["date"] for r in rows.values())))]:
        tmp=dest/(name+".tmp");tmp.write_text(json.dumps(value,ensure_ascii=False),encoding="utf8");tmp.replace(dest/(name+".json"))
    print(len(rows),max(r["date"] for r in rows.values()))
if __name__=="__main__":main()
