@echo off
setlocal
cd /d "%~dp0" || exit /b 1
set "PYTHON=python"
if exist ".venv\Scripts\python.exe" set "PYTHON=.venv\Scripts\python.exe"
"%PYTHON%" -c "import flask, pymupdf, werkzeug" 2>nul
if errorlevel 1 (
  echo Please install the Python dependencies as described in README.md.
  pause
  exit /b 1
)
echo Starting SupportMind. Open the local address printed below.
echo Keep this window open while you use the app.
"%PYTHON%" launch.py
if errorlevel 1 pause
