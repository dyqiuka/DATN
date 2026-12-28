@echo off
cd /d "%~dp0"
start "HR-Insight FastAPI" cmd /k "python -m uvicorn src.api.main:app --host 127.0.0.1 --port 8000"
cd /d "%~dp0frontend-web"
npm run dev
pause
