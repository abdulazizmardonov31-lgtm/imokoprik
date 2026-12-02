@echo off
rem ImoKo'prik + IP kamera (EZVIZ H6c yoki boshqa RTSP kamera). Kerak: Python + opencv-python
rem Kamera kodi: KAMERA_PAROL muhitidan, KameraAI ombori (shu kompyuterda) yoki yashirin so'raladi.
cd /d "%~dp0"
set PY=python
where py >nul 2>nul && set PY=py
start http://localhost:8000/#ip
%PY% kamera.py
pause