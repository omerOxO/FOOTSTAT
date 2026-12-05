import json
import os
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from app import app
from model import DATA, History, WINDOW


class PredictionTests(unittest.TestCase):
    def test_window_retains_latest_60(self):
        history = History()
        for i in range(65):
            history.add(dict(home="A", away="B", hg=i, ag=1), "2024-01-01")
        self.assertEqual(len(history.records["A"]), WINDOW)
        self.assertEqual(history.records["A"][0][0], 5)
        self.assertEqual(history.records["B"][-1][1], 64)

    @patch.dict(os.environ, {"ML_SERVICE_KEY": "local-test","APP_MODE":"replay"})
    def test_service_and_reproducibility(self):
        exports = json.loads((DATA / "predictions.json").read_text("utf8"))
        rows = json.loads((DATA / "matches.json").read_text("utf8"))
        m = next(m for m in rows if m["id"] in exports)
        client = TestClient(app)
        fixture = dict(home=m["home"], away=m["away"], date=m["date"][:10])
        self.assertEqual(client.post("/predict", json=fixture).status_code, 401)
        headers = {"X-Service-Key": "local-test"}
        result = client.post("/predict", headers=headers, json=fixture).json()
        self.assertTrue(result["available"])
        self.assertEqual(result["probabilities"], exports[m["id"]]["probabilities"])
        self.assertAlmostEqual(sum(result["probabilities"].values()), 100)
        self.assertLess(result["dataThrough"], fixture["date"])
        self.assertEqual(result["history"], {"home": 60, "away": 60})
        unknown = client.post("/predict", headers=headers, json={**fixture, "home": "Unknown Team"}).json()
        self.assertFalse(unknown["available"])
        future = client.post("/predict", headers=headers, json={**fixture, "date": "2030-01-01"}).json()
        self.assertFalse(future["available"])
        injected = {**fixture, "history": [{**fixture, "hg": 1, "ag": 0}]}
        self.assertEqual(client.post("/predict", headers=headers, json=injected).status_code, 422)


if __name__ == "__main__":
    unittest.main()
