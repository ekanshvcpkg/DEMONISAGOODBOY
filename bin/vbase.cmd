@echo off
rem VBase launcher (Windows). Runs the engine from the plugin's own uv environment.
set "DIR=%~dp0.."
set PYTHONUTF8=1
if exist "%DIR%\.venv\Scripts\python.exe" (
  "%DIR%\.venv\Scripts\python.exe" -m vbase.cli %*
) else (
  uv run --project "%DIR%" python -m vbase.cli %*
)
