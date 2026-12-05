Set-Location (Join-Path $PSScriptRoot '..')
$cfg=Get-Content -Raw .football-iq/local-db.json | ConvertFrom-Json
$env:ML_SERVICE_KEY=$cfg.key
$env:MODEL_MODE='current'
$env:DATA_DIR=(Resolve-Path ml-service/current).Path
if(!$env:SEQ_LEN){$env:SEQ_LEN='30'}
python -m uvicorn app:app --app-dir ml-service --host 127.0.0.1 --port 8047
