@echo off
cd /d "%~dp0"
python test_pdf.py
if errorlevel 1 pause
