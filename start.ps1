# Vanishing Directions: Starts both FastAPI backend (:8000) and Vite frontend (:5173)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir = Join-Path $Root "backend"
$FrontendDir = Join-Path $Root "frontend"

# Find Python executable
$PythonExe = "python"
if (Test-Path "C:\Program Files\Python314\python.exe") {
    $PythonExe = "C:\Program Files\Python314\python.exe"
} elseif (Test-Path (Join-Path $BackendDir ".venv\Scripts\python.exe")) {
    $PythonExe = Join-Path $BackendDir ".venv\Scripts\python.exe"
}

Write-Host "Starting FastAPI backend on http://127.0.0.1:8000 ..." -ForegroundColor Cyan
$backendJob = Start-Process -FilePath $PythonExe -ArgumentList "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", "8000", "--reload" -WorkingDirectory $BackendDir -PassThru -NoNewWindow

Start-Sleep -Seconds 2

Write-Host "Starting Vite frontend on http://localhost:5173 ..." -ForegroundColor Green
$frontendJob = Start-Process -FilePath "npm.cmd" -ArgumentList "run", "dev" -WorkingDirectory $FrontendDir -PassThru -NoNewWindow

Write-Host ""
Write-Host "=====================================================" -ForegroundColor Yellow
Write-Host " Vanishing Directions is running!" -ForegroundColor Yellow
Write-Host "   Frontend: http://localhost:5173" -ForegroundColor White
Write-Host "   Backend : http://127.0.0.1:8000/docs" -ForegroundColor White
Write-Host "   Press Ctrl+C to stop both servers." -ForegroundColor Gray
Write-Host "=====================================================" -ForegroundColor Yellow

try {
    Wait-Process -Id $frontendJob.Id
} finally {
    if ($backendJob -and !$backendJob.HasExited) { Stop-Process -Id $backendJob.Id -Force -ErrorAction SilentlyContinue }
    if ($frontendJob -and !$frontendJob.HasExited) { Stop-Process -Id $frontendJob.Id -Force -ErrorAction SilentlyContinue }
}
