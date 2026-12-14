@echo off
rem Chay cong cu tao phien. Dat EHUB_SERVER va EHUB_ADMIN_ORIGIN neu may chu khong phai may nay.
"%~dp0..\backend\node_modules\.bin\tsx.cmd" --tsconfig "%~dp0tsconfig.json" "%~dp0main.ts"
