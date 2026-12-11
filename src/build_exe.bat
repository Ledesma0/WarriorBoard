@echo off
setlocal
cd /d "%~dp0.."
python "%~dp0bundle.py" --exe
if errorlevel 1 (
  echo [ERRO] Falha ao compilar WarriorBoard.exe
  pause
  exit /b 1
)
pause
