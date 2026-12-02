@echo off
cd /d "%~dp0web"
echo Brauzerda http://localhost:8000 oching. To'xtatish: Ctrl+C
start http://localhost:8000
rem py launcher bo'lmasa (Microsoft Store Python) python ishlatiladi
set PY=python
where py >nul 2>nul && set PY=py
%PY% -m http.server 8000