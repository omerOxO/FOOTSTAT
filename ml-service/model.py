from collections import defaultdict, deque
from datetime import date
from itertools import groupby
from pathlib import Path
import json
import os

import numpy as np
import torch
from torch import nn

ROOT = Path(__file__).resolve().parent
DATA = Path(os.getenv("DATA_DIR", ROOT.parent / "data"))
LIVE_MODEL=os.getenv("MODEL_MODE")=="current"
if LIVE_MODEL and not os.getenv("DATA_DIR"):raise RuntimeError("Current provider DATA_DIR required")
CHECKPOINT = DATA / ("model-"+os.getenv("SEQ_LEN","30")+".pt") if LIVE_MODEL else ROOT / "model.pt"
WINDOW = int(os.getenv("SEQ_LEN","30")) if LIVE_MODEL else 60
if LIVE_MODEL and not 20<=WINDOW<=30:raise ValueError("SEQ_LEN must be 20–30")
VERSION = f"current-gru-{WINDOW}" if LIVE_MODEL else "gru-league-2024.1"
FEATURES = ["goals_for", "goals_against", "home", "opponent_elo", "rest",
            "opponent_history_known", "rest_known"]


OPTIONAL=["possession","shots","on_target","xg","cards"]
if LIVE_MODEL: FEATURES += ["result","domestic_league"]+OPTIONAL+[s+"_known" for s in OPTIONAL]

def gap(current, previous):
    return min((date.fromisoformat(current) - date.fromisoformat(previous)).days, 90) if previous else 0


class History:
    def __init__(self):
        self.records = defaultdict(lambda: deque(maxlen=WINDOW))
        self.elo = defaultdict(lambda: 1500.)
        self.latest = {}
        self.meetings=defaultdict(lambda:deque(maxlen=5))

    def features(self, home, away, day):
        if min(len(self.records[t]) for t in (home, away)) < WINDOW:
            return None
        context = [self.elo[home] - self.elo[away], gap(day, self.latest[home]), gap(day, self.latest[away])]
        if LIVE_MODEL:
            meetings=self.meetings[(home,away)];context.extend([sum(meetings)/len(meetings) if meetings else 0,bool(meetings)])
        return np.array([self.records[home], self.records[away]], np.float32), np.array(context, np.float32)

    def add(self, row, day):
        home, away, hg, ag = (row[k] for k in ("home", "away", "hg", "ag"))
        expected = 1 / (1 + 10 ** ((self.elo[away] - self.elo[home] - 65) / 400))
        for team, opponent, gf, ga in [(home, away, hg, ag), (away, home, ag, hg)]:
            self.records[team].append([gf, ga, int(team == home), self.elo[opponent],
                                       gap(day, self.latest.get(team)), opponent in self.latest, team in self.latest])
            if LIVE_MODEL:
                stats=row.get("homeStats" if team==home else "awayStats",{}) or {};self.records[team][-1].extend([int(gf>ga)-int(gf<ga),1]+[float(stats.get(k) or 0) for k in OPTIONAL]+[stats.get(k) is not None for k in OPTIONAL])
        self.meetings[(home,away)].append(hg-ag);self.meetings[(away,home)].append(ag-hg)
        self.latest.update({home: day, away: day})
        change = 20 * ((1 if hg > ag else 0.5 if hg == ag else 0) - expected)
        self.elo[home] += change
        self.elo[away] -= change


def read_matches():
    return sorted(json.loads((DATA / "matches.json").read_text("utf8")), key=lambda row: row["date"])


def samples(rows):
    history = History()
    for day, group in groupby(rows, key=lambda m: m["date"][:10]):
        fixtures = list(group)
        for row in fixtures:
            features = history.features(row["home"], row["away"], day)
            if features is not None:
                yield row, *features
        for row in fixtures:
            history.add(row, day)


class MatchGRU(nn.Module):
    def __init__(self):
        super().__init__()
        self.gru = nn.GRU(len(FEATURES), 12, batch_first=True)
        self.head = nn.Sequential(nn.Linear(2 * (12 + len(FEATURES)) + (5 if LIVE_MODEL else 3), 24), nn.SiLU(), nn.Linear(24, 5))

    def forward(self, sequence, context):
        sides = sequence.flatten(0, 1)
        _, hidden = self.gru(sides)
        encoded = torch.cat([hidden[0], sides.mean(1)], dim=1).reshape(len(context), -1)
        output = self.head(torch.cat([encoded, context], dim=1))
        return output[:, :3], nn.functional.softplus(output[:, 3:]) + 0.01
