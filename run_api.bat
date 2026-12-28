@echo off
cd /d "%~dp0"
python -m uvicorn src.api.main:app --reload --port 8000
pause
