#!/usr/bin/env python3
"""Build ONE self-contained HTML file from the project (CSS, JS and every asset inlined).

    python3 tools/build_single.py                       -> dist/alea-single.html   (a full page you can double-click, works offline)
    python3 tools/build_single.py --fragment -o x.html  -> same content without <html>/<head>/<body> wrappers (for hosts that add their own)

It reads index.html, so the order of the <link>/<script> tags there is the order used in the single file too.
"""
import argparse, base64, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MIME = {'.mp3': 'audio/mpeg', '.gif': 'image/gif', '.png': 'image/png'}

def read(path):
    with open(os.path.join(ROOT, path), encoding='utf-8') as f:
        return f.read()

def embedded_assets():
    """Every file under assets/ as base64, keyed by its path inside assets/ (the same keys the game uses)."""
    out = {}
    base = os.path.join(ROOT, 'assets')
    for folder, _, files in os.walk(base):
        for name in sorted(files):
            p = os.path.join(folder, name)
            if os.path.splitext(name)[1] not in MIME: continue
            with open(p, 'rb') as f:
                out[os.path.relpath(p, base).replace(os.sep, '/')] = base64.b64encode(f.read()).decode()
    return out

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--fragment', action='store_true', help='no <html>/<head>/<body> wrappers')
    ap.add_argument('-o', '--out', default=os.path.join(ROOT, 'dist', 'alea-single.html'))
    args = ap.parse_args()

    html = read('index.html')
    # 1. CSS: <link rel="stylesheet" href="css/x.css"> -> <style>...</style>
    html = re.sub(r'<link rel="stylesheet" href="(css/[^"]+)">\n?', lambda m: '<style>\n' + read(m.group(1)) + '</style>\n', html)
    # 2. JS: <script src="js/x.js"></script> -> inline. The assets go first, as one big object.
    assets = embedded_assets()
    first = [True]
    def inline(m):
        code = read(m.group(1)).replace('</script', '<\\/script')
        pre = ''
        if first[0]:
            pre = '<script>window.EMBEDDED_ASSETS=' + json.dumps(assets, separators=(',', ':')) + ';</script>\n'; first[0] = False
        return pre + '<script>\n' + code + '</script>\n'
    html = re.sub(r'<script src="(js/[^"]+)"></script>\n?', inline, html)

    if args.fragment:
        html = re.sub(r'<!doctype html>\s*|<html[^>]*>\s*|<head>\s*|</head>\s*|<body>\s*|</body>\s*|</html>\s*', '', html, flags=re.I)
        html = re.sub(r'<meta name="viewport"[^>]*>\n', '<meta name="claude:viewport-fit-sides" content="cover">\n', html)
    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    with open(args.out, 'w', encoding='utf-8') as f:
        f.write(html)
    print(f'wrote {args.out}  ({len(html) / 1e6:.1f} MB, {len(assets)} assets embedded)')

if __name__ == '__main__':
    main()
