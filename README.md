# Fly Pie

`fly-pie.html` is the finished game: open it in a browser.

To rebuild after editing `src/` (needs Node, Python 3):

    npm install
    pip install fonttools brotli
    python3 build.py          # writes fly-pie.html
    python3 build.py --dev    # writes build/dev.html, exposes window.FP for debugging
