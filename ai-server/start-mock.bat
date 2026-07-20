@echo off
cd /d %~dp0
if not exist .venv python -m venv .venv
call .venv\Scripts\activate.bat
pip install -q -r requirements-api.txt -r requirements-dev.txt
if not exist .env copy .env.example .env >nul
python start.py
