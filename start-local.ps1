# CodeSentra AI — Local Development Quickstart (Windows PowerShell)
# Usage: .\start-local.ps1
$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$backendDir = Join-Path $root "EDISem3\backend"
$venvPy = Join-Path $backendDir ".venv\Scripts\python.exe"

if (-not (Test-Path $venvPy)) {
  Write-Host "Creating Python virtual environment..."
  python -m venv (Join-Path $backendDir ".venv")
  & $venvPy -m pip install -r (Join-Path $backendDir "requirements.txt")
}

if (-not $env:JWT_SECRET) {
  $env:JWT_SECRET = & $venvPy -c "import secrets; print(secrets.token_urlsafe(48))"
  Write-Host "Generated ephemeral JWT_SECRET for this session."
}

Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$backendDir'; `$env:JWT_SECRET='$env:JWT_SECRET'; & '$venvPy' -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload"

Write-Host "Starting frontend on http://localhost:8443 ..."
Set-Location $root
npm run dev
