@echo off
rem Runs the game from the loose files. Needs Python. Closing this window stops it.
start "" http://localhost:8000
python -m http.server 8000
