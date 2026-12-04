# Football IQ model evaluation

A shared 12-unit GRU processes two sequences of 60 prior covered domestic league matches. Seven features encode goals for and against, home advantage, opponent Elo, rest days, and indicators for available opponent and rest history. The network combines those sequences with relative rating and both teams’ rest intervals. The outcome head produces three probabilities. Two positive goal means feed independent Poisson scoreline distributions.

All fixtures on a date receive their features before the training pipeline applies that date’s results. Training-only scalers, chronological validation, early stopping and a validation-fitted temperature protect the held-out test interval.

| Split | Dates | Fixtures |
| --- | --- | ---: |
| Train | December 2019–June 2023 | 4,458 |
| Validation | August 2023–June 2024 | 1,491 |
| Test | August 2024–May 2025 | 1,479 |

Of 12,513 domestic results, 5,085 lacked 60 prior covered matches for both sides. Seven additional test fixtures fail the 120-day freshness check for publication. The export contains 1,472 pre-match forecasts. Historical inputs exclude cups, injuries, lineups and shot-level xG. Dates, score data and venue side support the trained feature set.

## Results

| Model | Held-out log loss |
| --- | ---: |
| GRU | 0.98783 |
| Logistic regression | 0.98810 |
| Random forest | 0.99754 |

The GRU had the lowest validation log loss. On the test interval it achieved **52.33% accuracy**, macro precision 0.432, macro recall 0.456, macro F1 0.393, Brier score 0.590 and expected calibration error 0.020. The model correctly selected a draw as its top outcome in only **1 of 374 actual draws**. The held-out advantage over logistic regression was small.

Mean absolute goal errors were 0.944 for home teams and 0.872 for away teams. Displayed confidence is the largest calibrated outcome probability. Explanations measure how the leading outcome probability changes when a feature group is reset to its training mean. Explanations describe model sensitivity.

The [machine-readable evaluation](../ml-service/evaluation.json) includes the confusion matrices, calibration bins and comparisons. [Training](../ml-service/train.py) saves scalers, calibration cutoff, temperature and version in the checkpoint. The [inference service](../ml-service/app.py) rejects untrusted requests, future history and duplicates, and returns coverage and freshness with each forecast.
