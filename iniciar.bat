@echo off
cd /d "%~dp0"
set PORT=3456
start "" /b cmd /c "timeout /t 2 >nul && start http://localhost:%PORT%"
echo TechShortlink rodando em http://localhost:%PORT% (feche esta janela para parar)
node src/server.js
