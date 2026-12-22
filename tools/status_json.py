# Rebuild data/status.json (instant first paint) from the website itself. Needs the site served on localhost:8796.
import json, os
from playwright.sync_api import sync_playwright
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data', 'status.json')
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8796/index.html?classic')
    pg.wait_for_function('typeof statusJSON === "function" && typeof S !== "undefined" && S.M', timeout=120000)
    pg.wait_for_timeout(4000)
    x = pg.evaluate('statusJSON()')
    while isinstance(x, str): x = json.loads(x)
    json.dump(x, open(OUT, 'w'), indent=1, ensure_ascii=False)
    print('errors', errs[:3]); b.close()
