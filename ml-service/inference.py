from datetime import date, datetime, timezone
from itertools import groupby
import json
import math

import numpy as np
import torch

from model import CHECKPOINT, DATA, WINDOW, History, MatchGRU, read_matches


class Engine:
    def __init__(self):
        self.ck = torch.load(CHECKPOINT, map_location="cpu", weights_only=True)
        self.net = MatchGRU().eval()
        self.net.load_state_dict(self.ck["state"])
        torch.set_num_threads(2)

    @torch.inference_mode()
    def predict(self, history, home, away, day):
        coverage = {side: len(history.records.get(team, ())) for side, team in [("home", home), ("away", away)]}
        base = dict(history=coverage, modelVersion=self.ck["version"], generatedAt=datetime.now(timezone.utc).isoformat(),
                    dataThrough=max((history.latest[t] for t in (home, away) if t in history.latest), default=None))
        if day <= self.ck["calibrationThrough"]:
            return dict(**base, available=False, reason="Fixture precedes the model calibration cutoff.")
        if min(coverage.values()) < WINDOW:
            return dict(**base, available=False, reason="Both clubs need the configured window of prior covered matches.")
        if any((date.fromisoformat(day) - date.fromisoformat(history.latest[t])).days > 120 for t in (home, away)):
            return dict(**base, available=False, reason="A club's latest covered match is over 120 days old.")
        raw, context = history.features(home, away, day)
        seq = (torch.tensor(raw) - self.ck["xm"]) / self.ck["xs"]
        ctx = (torch.tensor(context) - self.ck["cm"]) / self.ck["cs"]
        # Compare the forecast with one feature group at its training mean.
        seqs, contexts = seq.repeat(4, 1, 1, 1), ctx.repeat(4, 1)
        seqs[1, :, :, :2] = 0
        seqs[2, :, :, 3] = 0
        contexts[2, 0] = 0
        seqs[3, :, :, 4] = 0
        contexts[3, 1:3] = 0
        logits, rates = self.net(seqs, contexts)
        p = (logits / self.ck["temperature"]).softmax(-1).numpy()
        winner = int(p[0].argmax())
        pct = np.floor(1000 * p[0]).astype(int)
        remainder = 1000 - pct.sum()
        pct[np.argsort(-(1000 * p[0] - pct))[:remainder]] += 1
        means = rates[0].tolist()
        scores = []
        for hg in range(11):
            for ag in range(11):
                weight = math.exp(-sum(means)) * means[0] ** hg / math.factorial(hg) * means[1] ** ag / math.factorial(ag)
                scores.append(dict(score=f"{hg}–{ag}", probability=round(100 * weight, 2)))
        factors = ["Historical goals scored and conceded", "Opponent strength and relative team rating", "Rest intervals"]
        outcome = ["home win", "draw", "away win"][winner]
        order = sorted(range(3), key=lambda k: -abs(p[0, winner] - p[k+1, winner]))
        explanation = [f"{factors[k]}: {100 * (p[0,winner] - p[k+1,winner]):+.1f} percentage points for a {outcome} "
                       "compared with setting this feature group to its training mean." for k in order]
        return dict(**base, available=True, probabilities=dict(zip(["home", "draw", "away"], (pct/10).tolist())),
                    expectedGoals=dict(zip(["home", "away"], [round(m, 2) for m in means])),
                    scorelines=sorted(scores, key=lambda v: -v["probability"])[:3], confidence=pct[winner]/10,
                    explanation=explanation)


def export_predictions(rows):
    engine, history, predictions = Engine(), History(), {}
    for day, group in groupby(rows, key=lambda m: m["date"][:10]):
        fixtures = list(group)
        if day > engine.ck["calibrationThrough"]:
            for m in fixtures:
                result = engine.predict(history, m["home"], m["away"], day)
                if result["available"]:
                    predictions[m["id"]] = result
        for m in fixtures:
            history.add(m, day)
    (DATA / "predictions.json").write_text(json.dumps(predictions, ensure_ascii=False, separators=(",", ":")), encoding="utf8")
    print(f"Exported {len(predictions)} eligible archive forecasts.")


if __name__ == "__main__":
    export_predictions(read_matches())
