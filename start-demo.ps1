# Starts the ShopInsight AI demo on this computer only. Press Ctrl+C to stop.
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$env:AUTH_DISABLED = "1"  # localhost only
$api = Start-Process -PassThru -WindowStyle Minimized -WorkingDirectory $root -FilePath "$root\.venv\Scripts\python.exe" -ArgumentList "-m uvicorn backend.app.main:app --timeout-keep-alive 75 --host 127.0.0.1 --port 8000"
try {
  Set-Location "$root\frontend"
  & node "node_modules\next\dist\bin\next" start --hostname 127.0.0.1 --port 3000
} finally {
  Stop-Process -Id $api.Id -ErrorAction SilentlyContinue
}
