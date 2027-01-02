@echo off
py "%~dp0make-phase-bars.py" %*
if errorlevel 1 (
    python "%~dp0make-phase-bars.py" %*
)
pause
