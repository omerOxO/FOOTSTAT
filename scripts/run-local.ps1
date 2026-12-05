param([int]$Port=4177)
Set-Location (Join-Path $PSScriptRoot '..')
$cfg=Get-Content -Raw .football-iq/local-db.json | ConvertFrom-Json
$env:DATABASE_URL="postgresql://football:"+$cfg.password+"@127.0.0.1:5447/postgres"
$env:ML_SERVICE_KEY=$cfg.key
$env:ML_SERVICE_URL='http://127.0.0.1:8047'
$env:PORT=[string]$Port
$env:APP_MODE='live'
npm.cmd start
