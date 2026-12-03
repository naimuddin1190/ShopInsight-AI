# Starts the ShopInsight AI demo on this computer only.
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$env:AUTH_DISABLED = "1"  # localhost only
$api = Start-Process -PassThru -WindowStyle Minimized -WorkingDirectory $root "$root\.venv\Scripts\python.exe" "-m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000"
try {
  Set-Location "$root\frontend"
  npm run start -- --hostname 127.0.0.1 --port 3000
} finally {
  Stop-Process -Id $api.Id -ErrorAction SilentlyContinue
}
