@echo off
setlocal
chcp 65001 >nul
title Cupom Automatico - Gerador local
cd /d "%~dp0"
echo.
echo  CUPOM AUTOMATICO - Links de afiliado
echo  O gerador do PC funciona sem vincular o WhatsApp.
echo.
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)" 2>nul
if errorlevel 1 (
  echo  Instale o Node.js 24 ou mais recente em https://nodejs.org/
  pause
  exit /b 1
)
if not exist "node_modules\baileys\package.json" goto instalar
if not exist "node_modules\express\package.json" goto instalar
if not exist "node_modules\qrcode\package.json" goto instalar
goto iniciar
:instalar
echo  Preparando as dependencias...
call npm.cmd ci --ignore-scripts --no-fund --no-audit
if errorlevel 1 (
  echo  Nao foi possivel instalar as dependencias. Verifique sua conexao.
  pause
  exit /b 1
)
:iniciar
set "ABRIR_NAVEGADOR=1"
echo  Mantenha esta janela aberta para usar o programa.
node server.js
if errorlevel 1 pause
endlocal
