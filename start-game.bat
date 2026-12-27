@echo off
setlocal
chcp 65001 >nul
title Balance Forge

rem Запуск игры: Vite dev-server + открытие в стандартном браузере (флаг --open).

cd /d "%~dp0"

rem --- выбор пакетного менеджера: pnpm, иначе npm (если pnpm не в PATH) ---
where pnpm >nul 2>nul
if not errorlevel 1 goto use_pnpm

where npm >nul 2>nul
if not errorlevel 1 goto use_npm

echo [Balance Forge] Не найден пакетный менеджер (pnpm/npm).
echo Установите Node.js 20+ и pnpm: npm i -g pnpm@9.12.0
echo.
pause
exit /b 1

:use_pnpm
set "PM=pnpm"
set "PM_RUN=pnpm"
goto check_deps

:use_npm
set "PM=npm"
set "PM_RUN=npm run"
goto check_deps

:check_deps
rem --- при отсутствии зависимостей — установить ---
if not exist "node_modules" (
  echo [Balance Forge] Установка зависимостей...
  call %PM% install
  if errorlevel 1 (
    echo [Balance Forge] Ошибка установки зависимостей.
    pause
    exit /b 1
  )
)

echo [Balance Forge] Запуск dev-сервера и открытие браузера...
echo Для остановки нажмите Ctrl+C.
echo.
call %PM_RUN% dev -- --open
if errorlevel 1 (
  echo.
  echo [Balance Forge] Не удалось запустить dev-сервер.
  pause
  exit /b 1
)

endlocal
