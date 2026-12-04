from bisect import bisect_left
from datetime import date as Day
from functools import lru_cache
import os
import secrets
from typing import Annotated

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field, model_validator

from inference import Engine
from model import History, read_matches

app = FastAPI(title="Football IQ inference", version="1.0")
engine = Engine()
records = read_matches()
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
    return {"ready": True, "modelVersion": engine.ck["version"]}


@app.post("/predict", dependencies=[Depends(authenticate)])
def predict(fixture: Fixture):
    day = fixture.date.isoformat()
    history = prior_history(day)
    if fixture.history:
        # Cached histories are immutable across requests.
        from copy import deepcopy
        history = deepcopy(history)
        seen = set()
        for match in sorted(fixture.history, key=lambda m: m.date):
            stamp = match.date.isoformat()
            if stamp >= day:
                raise HTTPException(422, "Every historical result must precede the target date")
            if stamp <= days[-1]:
                continue
            key = (stamp, match.home, match.away)
            if key in seen:
                raise HTTPException(422, "Duplicate historical match")
            seen.add(key)
            history.add(match.model_dump(), stamp)
    return engine.predict(history, fixture.home, fixture.away, day)
