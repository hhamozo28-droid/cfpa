@echo off
chcp 65001 >nul
title تسيير مصلحة التكوين الحضوري
cd /d "%~dp0"
echo جاري تشغيل برنامج تسيير مصلحة التكوين الحضوري...
echo افتح المتصفح على: http://localhost:3105
start "" http://localhost:3105
node server.js
pause
