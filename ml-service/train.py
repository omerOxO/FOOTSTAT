import os
"""Chronological model selection, calibration and frozen holdout evaluation."""
from copy import deepcopy
import hashlib
import json
from datetime import datetime, timezone

import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix, log_loss, precision_recall_fscore_support
import torch
from torch.nn import functional as F

from model import LIVE_MODEL, WINDOW, CHECKPOINT, DATA, ROOT, VERSION, MatchGRU, read_matches, samples


def metrics(y, p):
    pred = p.argmax(1)
    precision, recall, f1, _ = precision_recall_fscore_support(y, pred, average="macro", zero_division=0)
    hits = pred == y
    confidence = p.max(1)
    bins = []
    for i in range(10):
        mask = (confidence >= i / 10) & (confidence < (i + 1) / 10 + (1e-10 if i == 9 else 0))
        if mask.any():
            bins.append(dict(count=int(mask.sum()), meanConfidence=float(confidence[mask].mean()),
                             accuracy=float(hits[mask].mean())))
    return dict(accuracy=accuracy_score(y, pred), macroPrecision=float(precision), macroRecall=float(recall),
                macroF1=float(f1), logLoss=log_loss(y, p), brier=float(np.square(p - np.eye(3)[y]).sum(1).mean()),
                ece=sum(b["count"] * abs(b["accuracy"] - b["meanConfidence"]) for b in bins) / len(y),
                calibration=bins, confusion=confusion_matrix(y, pred, labels=[0, 1, 2]).tolist())


def main():
    torch.manual_seed(24)
    torch.set_num_threads(2)
    matches = read_matches()
    rows, x, c = zip(*samples(matches))
    years = np.array([m["date"][:10] for m in rows])
    train, val, test = years < "2023-07-01", (years >= "2023-07-01") & (years < "2024-07-01"), years >= "2024-07-01"
    if LIVE_MODEL:
        unique=np.unique(years);early=os.getenv("WALK_FORWARD")=="early";cut1,cut2=unique[int((.50 if early else .68)*len(unique))],unique[int((.68 if early else .84)*len(unique))];train,val,test=years<cut1,(years>=cut1)&(years<cut2),(years>=cut2)&((years<unique[int(.84*len(unique))]) if early else True)
    goals = torch.tensor([[m["hg"], m["ag"]] for m in rows], dtype=torch.float32)
    labels = torch.tensor([0 if m["hg"] > m["ag"] else 2 if m["hg"] < m["ag"] else 1 for m in rows])
    x, c = torch.tensor(np.array(x)), torch.tensor(np.array(c))
    xm, xs = x[train].mean((0, 1, 2)), x[train].std((0, 1, 2)).clamp_min(1e-4)
    cm, cs = c[train].mean(0), c[train].std(0).clamp_min(1e-4)
    x, c = (x - xm) / xs, (c - cm) / cs
    model = MatchGRU()
    opt = torch.optim.AdamW(model.parameters(), lr=0.003)
    criterion = torch.nn.PoissonNLLLoss(log_input=False)
    best, stale, best_weights = float("inf"), 0, None
    for epoch in range(24):
        model.train()
        for ids in torch.tensor(np.flatnonzero(train))[torch.randperm(train.sum())].split(256):
            logits, rates = model(x[ids], c[ids])
            loss = F.cross_entropy(logits, labels[ids],weight=torch.tensor([1.,1.35,1.]) if LIVE_MODEL else None) + 0.25 * criterion(rates, goals[ids])
            opt.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 2.)
            opt.step()
        model.eval()
        with torch.no_grad():
            value = F.cross_entropy(model(x[val], c[val])[0], labels[val]).item()
        print(f"epoch {epoch+1} validation log loss {value:.4f}", flush=True)
        if value < best - 0.0001:
            best, stale, best_weights = value, 0, deepcopy(model.state_dict())
        else:
            stale += 1
            if stale == 4:
                break
    model.load_state_dict(best_weights)
    with torch.no_grad():
        vl, _ = model(x[val], c[val])
        temperatures = np.linspace(0.75, 1.5, 31)
        temperature = float(min(temperatures, key=lambda t: F.cross_entropy(vl / t, labels[val]).item()))
        tl, rates = model(x[test], c[test])
        probs = (tl / temperature).softmax(1).double().numpy()
    probs /= probs.sum(1, keepdims=True)
    results = {"GRU": metrics(labels[test].numpy(), probs)}
    validation = {"GRU": F.cross_entropy(vl / temperature, labels[val]).item()}
    baseline = np.column_stack([x.mean(2).flatten(1).numpy(), x[:, :, -5:].mean(2).flatten(1).numpy(), c.numpy()])
    estimators = [("Logistic regression", LogisticRegression(max_iter=500)),
                            ("Random forest", RandomForestClassifier(n_estimators=100, min_samples_leaf=18,
                                                                    random_state=24, n_jobs=2))]
    if LIVE_MODEL:
        from xgboost import XGBClassifier
        estimators.append(("XGBoost",XGBClassifier(max_depth=3,n_estimators=100,n_jobs=2,random_state=24)))
    for name,estimator in estimators:
        estimator.fit(baseline[train], labels[train].numpy())
        validation[name] = log_loss(labels[val], estimator.predict_proba(baseline[val]))
        results[name] = metrics(labels[test].numpy(), estimator.predict_proba(baseline[test]))
    stamp = datetime.now(timezone.utc).isoformat()
    torch.save(dict(state=best_weights, xm=xm, xs=xs, cm=cm, cs=cs, temperature=temperature,
                    version=VERSION, trainingThrough=max(years[train]).item(), calibrationThrough=max(years[val]).item(),
                    createdAt=stamp), CHECKPOINT)
    report = dict(version=VERSION, createdAt=stamp, archiveRows=len(matches),
                  archiveSHA256=hashlib.sha256((DATA / "matches.json").read_bytes()).hexdigest(),
                  splits={key:dict(count=int(mask.sum()), first=str(min(years[mask])), last=str(max(years[mask])))
                          for key, mask in [("train", train), ("validation", val), ("test", test)]},
                  excludedInsufficientHistory=len(matches)-len(rows), validationLogLoss=validation,
                  temperature=temperature, epochs=epoch+1, outcomes=["home", "draw", "away"],
                  metrics=results, goalMAE=(rates - goals[test]).abs().mean(0).tolist())
    report["window"]=WINDOW
    for result in report["metrics"].values():
        matrix=np.array(result["confusion"]);result["perClassRecall"]=(matrix.diagonal()/matrix.sum(1).clip(min=1)).tolist()
    ((DATA / f"evaluation-{WINDOW}.json") if LIVE_MODEL else ROOT / "evaluation.json").write_text(json.dumps(report, indent=2), encoding="utf8")
    if LIVE_MODEL:return
    from inference import export_predictions
    export_predictions(matches)


if __name__ == "__main__":
    main()
