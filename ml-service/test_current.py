"""Exercise the bundled current champion in a separate process from replay tests."""
import os
from pathlib import Path
import subprocess
import sys
import unittest


class CurrentForecastTests(unittest.TestCase):
    def test_current_model_contract(self):
        root = Path(__file__).resolve().parent
        check = """
from datetime import date, timedelta
from fastapi.testclient import TestClient
from app import app
client = TestClient(app)
headers = {"x-service-key":"test-service"}
day = date(2027,1,1)
rows = [dict(home="Test Home",away="Test Away",hg=i%3,ag=i%2,
             date=str(day-timedelta(days=30-i))) for i in range(30)]
request = dict(home="Test Home",away="Test Away",date=str(day),history=rows)
def predict(**changes):
    return client.post("/predict",headers=headers,json={**request,**changes})
assert not predict(history=rows[:-1]).json()["available"]
assert predict(history=rows+[dict(rows[-1],date=str(day))]).status_code == 422
assert predict(history=rows+[rows[-1]]).status_code == 422
result = predict().json()
assert result["available"] and result["history"] == {"home":30,"away":30}
assert abs(sum(result["probabilities"].values())-100)<1e-7
assert result["dataThrough"] < str(day)
late = predict(minute=90,homeScore=2,awayScore=1).json()
assert late["probabilities"]["home"] == 100
"""
        env = {**os.environ, "MODEL_MODE":"current", "DATA_DIR":str(root/"current"),
               "ML_SERVICE_KEY":"test-service", "SEQ_LEN":"30"}
        subprocess.run([sys.executable,"-c",check], cwd=root, env=env, check=True)
