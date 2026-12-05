# Current-provider model evaluation

Source: ESPN. 12,174 completed fixtures, through 2026-12-03T20:00Z. PostgreSQL stores the local live history. Inference reads only completed rows dated before kickoff day.

| Window | Validation log loss | Test fixtures | Test accuracy | Test log loss | Draw recall |
|---:|---:|---:|---:|---:|---:|
| 20 | 0.9937 | 1621 | 50.71% | 1.0054 | 9.23% |
| 25 | 0.9998 | 1560 | 51.54% | 1.0079 | 10.37% |
| 30 | 0.9976 | 1506 | 52.19% | 0.9994 | 2.47% |

30 remains the requested operating default. Twenty had the lowest validation loss. Eligibility varies by window, so the rows are not a paired comparison. Draw recall remains weak.

| 30-match model | Accuracy | Log loss | Brier | Macro F1 |
|---|---:|---:|---:|---:|
| GRU | 52.19% | 0.9994 | 0.5953 | 0.3968 |
| Logistic regression | 51.73% | 0.9945 | 0.5921 | 0.3999 |
| Random forest | 51.93% | 1.0023 | 0.5976 | 0.3861 |
| XGBoost | 49.07% | 1.0490 | 0.6268 | 0.4262 |

Earlier expanding-window GRU holdout log loss: 1.0010. Detailed split dates, calibration bins, per-class recall, precision and confusion matrices are in ml-service/evaluation.json.

The model uses draw-weighted outcome loss, a Poisson goal head, training-only scaling and validation temperature calibration. Home/away history, relative Elo, rest and head-to-head context are available. Detailed event metrics have missingness indicators. The present training source supplied score histories. Historical player-status snapshots and reliable red-card histories were unavailable. The in-play adjustment prices remaining goals using the score and regulation minute. Confidence is the largest calibrated class probability.

The local history worker checks for retraining after a successful refresh and then weekly. It requires 100 fresh eligible fixtures beyond both calibration cutoffs and the last promotion evaluation. It compares calibrated log loss on identical fixtures, atomically replaces the active checkpoint on improvement, and records the evaluation cutoff even if it retains the incumbent. FastAPI reloads changed checkpoints. The Compose deployment requires a separately scheduled history/training worker and persistent checkpoint storage to run this workflow.
