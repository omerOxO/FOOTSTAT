"""Train in isolation and promote only on a fresh, shared chronological holdout."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

import numpy as np
import torch
from torch.nn import functional as F

from model import MatchGRU, WINDOW, samples


def evaluate(checkpoint, sequence, context, labels):
    model = MatchGRU().eval()
    model.load_state_dict(checkpoint["state"])
    with torch.inference_mode():
        logits, _ = model((sequence - checkpoint["xm"]) / checkpoint["xs"],
                          (context - checkpoint["cm"]) / checkpoint["cs"])
        return F.cross_entropy(logits / checkpoint["temperature"], labels).item()


def main():
    root = Path(__file__).resolve().parent
    history = Path(os.environ["DATA_DIR"])
    active = Path(os.getenv("CHAMPION_DIR", root / "current")) / f"model-{WINDOW}.pt"
    rows = sorted(json.loads((history / "matches.json").read_text("utf8")), key=lambda row: row["date"])
    champion = torch.load(active, map_location="cpu", weights_only=True)
    baseline_report = json.loads((root / "evaluation.json").read_text("utf8"))
    # Never reuse the published model's evaluated holdout for a promotion.
    initial_end = baseline_report.get("splits", {}).get("test", {}).get("last")
    previous_end = champion.get("evaluatedThrough", initial_end)
    if not previous_end:
        raise ValueError("Champion evaluation cutoff is required")
    latest = rows[-1]["date"][:10]
    if sum(r["date"][:10] > previous_end for r in rows) < 100:
        print("Waiting for 100 fresh completed fixtures")
        return
    with tempfile.TemporaryDirectory(dir=history) as tmp:
        candidate_dir = Path(tmp)
        (candidate_dir / "matches.json").write_text(json.dumps(rows), encoding="utf8")
        subprocess.run([sys.executable, str(root / "train.py")], check=True,
                       env={**os.environ, "DATA_DIR": tmp, "MODEL_MODE": "current", "WALK_FORWARD": ""})
        path = candidate_dir / active.name
        candidate = torch.load(path, map_location="cpu", weights_only=True)
        cutoff = max(previous_end, candidate["calibrationThrough"], champion["calibrationThrough"])
        held = [(row, x, c) for row, x, c in samples(rows) if row["date"][:10] > cutoff]
        if len(held) < 100:
            return
        fixtures, x, c = zip(*held)
        args = (torch.tensor(np.stack(x)), torch.tensor(np.stack(c)),
                torch.tensor([0 if r["hg"] > r["ag"] else 2 if r["hg"] < r["ag"] else 1 for r in fixtures]))
        old, new = (evaluate(ck, *args) for ck in (champion, candidate))
        promoted = new < old
        chosen = candidate if promoted else champion
        if promoted:
            chosen["version"] += "-" + hashlib.sha256(path.read_bytes()).hexdigest()[:12]
        chosen["evaluatedThrough"] = latest
        chosen["promotion"] = dict(first=fixtures[0]["date"], last=latest, count=len(held),
                                   incumbentLogLoss=old, challengerLogLoss=new, promoted=promoted)
        pending = active.with_suffix(".next")
        torch.save(chosen, pending)
        os.replace(pending, active)
        print(json.dumps(chosen["promotion"]), flush=True)
        if promoted:
            report = json.loads((candidate_dir / f"evaluation-{WINDOW}.json").read_text("utf8"))
            report.update(version=chosen["version"], promotion=chosen["promotion"])
            target = history / f"evaluation-{WINDOW}.json"
            tmp_report = target.with_suffix(".next")
            tmp_report.write_text(json.dumps(report, indent=2), encoding="utf8")
            os.replace(tmp_report, target)


if __name__ == "__main__":
    main()
