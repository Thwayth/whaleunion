import os, re, json, sys, shutil
sys.path.insert(0, os.path.dirname(__file__))
from components import nav, ICONS
import screens as S

BASE = "/home/claude/whale"
SRC = f"{BASE}/src"
OUT = f"{BASE}/out"
CANVAS = f"{BASE}/canvas/project"
THEMES = {"ocean": "Ocean Brand", "mono": "Mono Pro"}
FONTS = "https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Golos+Text:wght@400;500;600;700;800&display=swap"

css = open(f"{SRC}/css/tokens.css").read() + "\n" + open(f"{SRC}/css/app.css").read()

def screen_list(theme):
    return S.all_screens(theme)

def body(theme, html, navi, height=None):
    st = "width:390px" + (f";height:{height}px" if height else "")
    n = nav(navi) if navi is not None else ""
    return f'<div class="app" data-theme="{theme}" style="{st}">{html}{n}</div>'

# ---------- 1. превью-страницы (для замера высоты и PNG) ----------
def previews():
    paths = []
    for theme in THEMES:
        d = f"{OUT}/preview/{theme}"; os.makedirs(d, exist_ok=True)
        for i, (sid, title, html, navi) in enumerate(screen_list(theme), 1):
            p = f"{d}/{i:02d}-{sid}.html"
            open(p, "w").write(f'<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>{title}</title>'
                               f'<link href="{FONTS}" rel="stylesheet"><style>body{{margin:0;background:#222}}\n{css}</style></head>'
                               f'<body>{body(theme, html, navi)}</body></html>')
            paths.append((theme, i, sid, title, p))
    return paths

# ---------- 2. рабочее SPA-приложение ----------
def spa():
    secs = []
    for sid, title, html, navi in S.all_screens("ocean", demo=False, spa=True):
        secs.append(f'<section data-screen="{sid}" data-nav="{"" if navi is None else navi}" aria-label="{title}">{html}</section>')
    import onboarding as OB
    import terminal as T
    coaches = "\n".join(OB.coach_html(k) for k in OB.COACH) + T.spa_sheets()
    html = f'''<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no">
<title>WhaleUnion</title>
<script src="https://telegram.org/js/telegram-web-app.js"></script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="{FONTS}" rel="stylesheet">
<link rel="stylesheet" href="css/tokens.css">
<link rel="stylesheet" href="css/app.css">
<style>html,body{{margin:0;background:#060A12}}</style>
</head>
<body>
<div class="app spa" data-theme="ocean">
{chr(10).join(secs)}
{nav(0)}
{coaches}
</div>
<script src="js/app.js"></script>
</body>
</html>
'''
    open(f"{SRC}/index.html", "w").write(html)

# ---------- 3. иконки и токены ----------
def assets():
    d = f"{SRC}/icons"; os.makedirs(d, exist_ok=True)
    for n, path in ICONS.items():
        open(f"{d}/{n}.svg", "w").write(
            f'<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
            f'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">{path}</svg>\n')
    tok = {}
    for theme in THEMES:
        block = re.search(r'\[data-theme="%s"\]\s*\{(.*?)\n\}' % theme, css, re.S).group(1)
        tok[theme] = {k: v.strip() for k, v in re.findall(r"--([\w-]+):\s*([^;]+);", block)}
    json.dump({"name": "WhaleUnion", "themes": tok}, open(f"{SRC}/tokens.json", "w"), ensure_ascii=False, indent=2)

# ---------- 4. артборды холста ----------
def artboards(heights):
    os.makedirs(CANVAS, exist_ok=True)
    files = []
    for theme in THEMES:
        for i, (sid, title, html, navi) in enumerate(screen_list(theme), 1):
            H = heights[(theme, sid)]
            name = f"{theme}-{i:02d}-{sid}.dc.html"
            doc = f'''<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<title>WhaleUnion · {THEMES[theme]} · {title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="{FONTS}" rel="stylesheet">
<style>
body{{margin:0}}
{css}
</style>
</helmet>
{body(theme, html, navi, H)}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":390,"height":{H}}}}}'>
class Component extends DCLogic {{
renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''
            assert "{{" not in html, sid
            open(f"{CANVAS}/{name}", "w").write(doc)
            files.append((theme, i, sid, title, name, H))
    return files

if __name__ == "__main__":
    step = sys.argv[1]
    if step == "pre":
        ps = previews(); spa(); assets()
        json.dump([p[:5] for p in ps], open(f"{OUT}/previews.json", "w"))
        print(len(ps), "previews")
    elif step == "boards":
        h = {tuple(k.split("|")): v for k, v in json.load(open(f"{OUT}/heights.json")).items()}
        fs = artboards(h)
        json.dump(fs, open(f"{OUT}/boards.json", "w"), ensure_ascii=False)
        print(len(fs), "artboards")
