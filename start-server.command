#!/bin/bash
# Mac/Linux: runs the game from the loose files. Needs Python 3. Closing the window stops it.
cd "$(dirname "$0")"
(sleep 1; (open http://localhost:8000 || xdg-open http://localhost:8000) >/dev/null 2>&1) &
python3 -m http.server 8000
