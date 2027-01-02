@echo off
py "%~dp0make-overlays.py" --split --open %*
if errorlevel 1 (
    python "%~dp0make-overlays.py" --split --open %*
)
pause
