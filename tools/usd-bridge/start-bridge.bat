@echo off
rem SAHAIYA Sim Studio helper for Windows: full NVIDIA USD assets and NVIDIA NIM prompts.
rem Double-click this file. The first run installs Python packages into .venv (about 100 MB).
cd /d "%~dp0"
where py >nul 2>nul && (set PY=py -3) || (set PY=python)
if not exist .venv\Scripts\python.exe (
  echo Setting up the helper (first run only)...
  %PY% -m venv .venv || (echo Python 3.9+ is needed: https://www.python.org/downloads/ & pause & exit /b 1)
  .venv\Scripts\python -m pip install --upgrade pip >nul
  .venv\Scripts\python -m pip install -r requirements.txt || (pause & exit /b 1)
)
echo Keep this window open while you use Sim Studio. Close it to stop the helper.
.venv\Scripts\python server.py
pause
