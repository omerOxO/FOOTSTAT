from bisect import bisect_left
from datetime import date as Day
from functools import lru_cache
import os
import secrets
from typing import Annotated

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field, model_validator

from inference import Engine
from model import CHECKPOINT, LIVE_MODEL, History, read_matches

app = FastAPI(title="Football IQ inference", version="1.0")
@lru_cache(maxsize=1)
def load_engine(revision):
    return Engine()


def current_engine():
    return load_engine(CHECKPOINT.stat().st_mtime_ns)


current_engine()
records = [] if LIVE_MODEL else read_matches()
days = [r["date"][:10] for r in records]


def authenticate(x_service_key: Annotated[str | None, Header()] = None):
    key = os.getenv("ML_SERVICE_KEY")
    if not key or not secrets.compare_digest(x_service_key or "", key):
        raise HTTPException(401, "Valid service credentials required")


class Clubs(BaseModel):
    home: str = Field(min_length=1, max_length=128)
    away: str = Field(min_length=1, max_length=128)
    date: Day

    @model_validator(mode="after")
    def distinct(self):
        if self.home == self.away:
            raise ValueError("A fixture must contain two distinct teams")
        return self


class CompletedMatch(Clubs):
    hg: int = Field(ge=0, le=100)
    ag: int = Field(ge=0, le=100)


class Fixture(Clubs):
    minute: int | None = Field(default=None, ge=0, le=150)
    homeScore: int | None = Field(default=None,ge=0)
    awayScore: int | None = Field(default=None,ge=0)
    # Trusted backend may supply newer, canonically mapped competitive league results.
    history: list[CompletedMatch] = Field(default_factory=list, max_length=20000)


@lru_cache(maxsize=8)
def prior_history(day):
    history = History()
    for row in records[:bisect_left(days, day)]:
        history.add(row, row["date"][:10])
    return history


@app.get("/health")
def health():
    return {"ready": True, "modelVersion": current_engine().ck["version"]}


@app.post("/predict", dependencies=[Depends(authenticate)])
def predict(fixture: Fixture):
    day = fixture.date.isoformat()
    if not LIVE_MODEL and os.getenv("APP_MODE","live")!="replay":return {"available":False,"reason":"Current model unavailable"}
    history = History() if LIVE_MODEL else prior_history(day)
    if fixture.history:
        # Cached histories are immutable across requests.
        from copy import deepcopy
        history = deepcopy(history)
        seen = set()
        for match in sorted(fixture.history, key=lambda m: m.date):
            stamp = match.date.isoformat()
            if stamp >= day:
                raise HTTPException(422, "Every historical result must precede the target date")
            if days and stamp <= days[-1]:
                continue
            key = (stamp, match.home, match.away)
            if key in seen:
                raise HTTPException(422, "Duplicate historical match")
            seen.add(key)
            history.add(match.model_dump(), stamp)
    result=current_engine().predict(history, fixture.home, fixture.away, day)
    if result["available"] and all(v is not None for v in (fixture.minute,fixture.homeScore,fixture.awayScore)):
        from math import exp,factorial
        fraction=max(0,(90-fixture.minute)/90)
        rates=[result["expectedGoals"][s]*fraction for s in ("home","away")]
        scores=[(fixture.homeScore+h,fixture.awayScore+a,exp(-sum(rates))*rates[0]**h*rates[1]**a/factorial(h)/factorial(a)) for h in range(15) for a in range(15)]
        mass=[sum(p for h,a,p in scores if v==(0 if h>a else 1 if h==a else 2)) for v in range(3)]
        pct=[round(100*p/sum(mass),1) for p in mass];pct[2]=round(100-pct[0]-pct[1],1)
        result.update(probabilities=dict(zip(("home","draw","away"),pct)),expectedGoals=dict(home=round(fixture.homeScore+rates[0],2),away=round(fixture.awayScore+rates[1],2)),scorelines=[dict(score=f"{h}–{a}",probability=round(p*100,1)) for h,a,p in sorted(scores,key=lambda x:-x[2])[:3]],confidence=max(pct),explanation=[f"Remaining-goals adjustment at minute {fixture.minute} with the score {fixture.homeScore}–{fixture.awayScore}."])
    return result
