@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Spoustim lokalni server na http://localhost:8000/  (ukonceni: zavri toto okno)
start "" "http://localhost:8000/?debug"
where py >/dev/null 2>/dev/null && (py -m http.server 8000 & goto :eof)
where python >/dev/null 2>/dev/null && (python -m http.server 8000 & goto :eof)
echo Python nebyl nalezen. Nainstaluj ho z python.org nebo napis Claudovi.
pause
