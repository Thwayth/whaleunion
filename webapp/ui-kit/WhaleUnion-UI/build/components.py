"""Общие компоненты разметки WhaleUnion. Возвращают строки HTML (строгий XHTML-совместимый синтаксис)."""
import random

ICONS = {
 "home": '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
 "assets": '<path d="M12 3 3 8l9 5 9-5z"/><path d="m3 13 9 5 9-5"/>',
 "trade": '<path d="M7 20V4M3 8l4-4 4 4M17 4v16M13 16l4 4 4-4"/>',
 "users": '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.8.8 3 2.6 3.5 5.2"/>',
 "wallet": '<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18M16 15h2"/>',
 "plus": '<path d="M12 5v14M5 12h14"/>',
 "up": '<path d="M12 19V5M6 11l6-6 6 6"/>',
 "down": '<path d="M12 5v14M6 13l6 6 6-6"/>',
 "swap": '<path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
 "history": '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
 "bell": '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 21h4"/>',
 "eye": '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
 "bot": '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 4v4M9 13v1M15 13v1M9 17h6"/><circle cx="12" cy="3.5" r="1"/>',
 "gift": '<rect x="3" y="8" width="18" height="5" rx="1"/><path d="M5 13v8h14v-8M12 8v13M12 8S10 3 7.5 4.5 9 8 12 8zM12 8s2-5 4.5-3.5S15 8 12 8z"/>',
 "chart": '<path d="M3 17l5-5 4 3 8-8"/><path d="M15 7h5v5"/>',
 "chat": '<path d="M4 5h16v11H9l-5 4z"/>',
 "book": '<path d="M4 4h6a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-5a2 2 0 0 0-2 2"/><path d="M20 4v14h-6"/>',
 "share": '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
 "chev": '<path d="m9 6 6 6-6 6"/>',
 "chevd": '<path d="m6 9 6 6 6-6"/>',
 "back": '<path d="m15 6-6 6 6 6"/>',
 "close": '<path d="M6 6l12 12M18 6 6 18"/>',
 "star": '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>',
 "expand": '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
 "spark": '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
 "shield": '<path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
 "search": '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
 "copy": '<rect x="8" y="8" width="12" height="12" rx="3"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
 "check": '<path d="m5 12 5 5 9-10"/>',
 "info": '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
 "alert": '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>',
 "refresh": '<path d="M20 11a8 8 0 0 0-14.6-4.5L4 8"/><path d="M4 4v4h4M4 13a8 8 0 0 0 14.6 4.5L20 16"/><path d="M20 20v-4h-4"/>',
 "settings": '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
 "globe": '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
 "moon": '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
 "vibrate": '<rect x="7" y="4" width="10" height="16" rx="2"/><path d="M3 9v6M21 9v6"/>',
 "logout": '<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l-5-5 5-5M5 12h11"/>',
 "send": '<path d="M21 3 3 10.5l7 2.5 2.5 7z"/><path d="m10 13 4-4"/>',
 "download": '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
 "story": '<circle cx="12" cy="12" r="9" stroke-dasharray="3 3"/><path d="M12 8v8M8 12h8"/>',
 "target": '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
 "clock": '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 "layers": '<path d="M12 3 3 8l9 5 9-5z"/><path d="m3 13 9 5 9-5"/>',
 "pulse": '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
 "trophy": '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5v2a3 3 0 0 0 3 3M16 6h3v2a3 3 0 0 1-3 3M12 13v4M8 21h8M10 17h4"/>',
 "filter": '<path d="M4 5h16l-6 8v5l-4 2v-7z"/>',
 "lock": '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
 "edit": '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
 "percent": '<path d="M19 5 5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
}

def ic(n, size=20, sw=1.8, cls=""):
    c = f' class="{cls}"' if cls else ""
    return (f'<svg{c} width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="{sw}" '
            f'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{ICONS[n]}</svg>')

COINS = {"BTC": "#F7931A", "ETH": "#627EEA", "APT": "#E5E7EB", "ICP": "#7C3AED", "AKE": "#64748B", "DOGE": "#C2A633",
         "DOT": "#E6007A", "EVAA": "#0EA5E9", "4STOCK": "#475569", "OP": "#FF0420", "AAVE": "#B6509E", "ADA": "#0033AD",
         "ARB": "#28A0F0", "ATOM": "#3B3F6B", "AVAX": "#E84142", "LTC": "#345D9D", "NEAR": "#E5E7EB", "ONDO": "#1E3A8A",
         "GRT": "#6747ED", "GOAT": "#8B5E3C", "LINK": "#2A5ADA", "DOGS": "#374151", "USDT": "#26A17B", "TON": "#0098EA",
         "PENDLE": "#2B4C7E", "RENDER": "#E11D48", "SOL": "#9945FF"}
LIGHT = {"APT", "NEAR", "DOGE"}

def coin(sym, size=36):
    c = COINS.get(sym, "#64748B")
    lab = sym[:3] if len(sym) <= 4 else sym[:2]
    if sym == "USDT": lab = "₮"
    col = "#111111" if sym in LIGHT else "#FFFFFF"
    return (f'<div class="coin" aria-hidden="true" style="width:{size}px;height:{size}px;background:{c};color:{col};'
            f'font-size:{int(size*(0.42 if sym=="USDT" else 0.3))}px">{lab}</div>')

_gid = [0]
def spark(seed, up, w=60, h=24, cls=None, fill=False, full=False):
    random.seed(seed); v = 50; pts = []
    for i in range(18):
        v += random.uniform(-6, 6) + (1.6 if up else -1.6); pts.append(v)
    mn, mx = min(pts), max(pts)
    xy = [(i * w / 17, h - 2 - (p - mn) / (mx - mn + 1e-9) * (h - 4)) for i, p in enumerate(pts)]
    d = "M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in xy)
    cls = cls or ("up" if up else "dn")
    area = ""
    if fill:
        _gid[0] += 1; gid = f"spk{_gid[0]}"
        area = (f'<defs><linearGradient id="{gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="st-{cls}" stop-opacity=".30"></stop>'
                f'<stop offset="1" class="st-{cls}" stop-opacity="0"></stop></linearGradient></defs>'
                f'<path d="{d} L{w},{h} L0,{h} Z" fill="url(#{gid})"></path>')
    wa = "100%" if full else w
    return (f'<svg width="{wa}" height="{h}" viewBox="0 0 {w} {h}" preserveAspectRatio="none" aria-hidden="true" style="display:block;flex:none">'
            f'{area}<path d="{d}" fill="none" class="s-{cls}" stroke-width="{2 if fill else 1.6}" stroke-linejoin="round"></path></svg>')

def fmt(p, dec=1):
    s = f"{p:,.{dec}f}".replace(",", " ").replace(".", ",")
    return s

def candles(w=358, h=210, entry=(64410, "Вход 64 410,0"), tp=(63800, "TP 63 800,0"), last=64045.6, lo_p=63600, hi_p=65200, seed=7, n=40):
    random.seed(seed); o = hi_p - (hi_p - lo_p) * 0.18; cs = []
    step = (hi_p - lo_p) / 16
    for i in range(n):
        c = o + random.uniform(-step * 1.6, step * 1.4) - step * 0.18
        hi = max(o, c) + random.uniform(.1, .9) * step; lo = min(o, c) - random.uniform(.1, .9) * step
        cs.append((o, c, hi, lo)); o = c
    shift = last - cs[-1][1]
    cs = [(a + shift, b + shift, c + shift, d + shift) for a, b, c, d in cs]
    ch = h - 44
    Y = lambda p: 6 + (hi_p - p) / (hi_p - lo_p) * (ch - 12)
    cw = (w - 56) / n
    o = [f'<svg width="100%" height="{h}" viewBox="0 0 {w} {h}" preserveAspectRatio="none" role="img" aria-label="Свечной график">']
    for k in range(5):
        p = hi_p - k * (hi_p - lo_p) / 4; y = Y(p)
        o.append(f'<line x1="0" x2="{w-52}" y1="{y:.1f}" y2="{y:.1f}" class="s-bd" stroke-width="1"></line>')
        o.append(f'<text x="{w-2}" y="{y+3:.1f}" text-anchor="end" font-size="9.5" class="f-mu">{fmt(p, 1 if hi_p > 100 else 4)}</text>')
    random.seed(seed + 1)
    for i, (a, b, hh, ll) in enumerate(cs):
        x = i * cw + cw / 2; k = "up" if b >= a else "dn"
        hh = min(hh, hi_p); ll = max(ll, lo_p)
        o.append(f'<line x1="{x:.1f}" x2="{x:.1f}" y1="{Y(hh):.1f}" y2="{Y(ll):.1f}" class="s-{k}" stroke-width="1"></line>')
        y1, y2 = Y(min(max(a, b), hi_p)), Y(max(min(a, b), lo_p))
        o.append(f'<rect x="{x-cw*0.32:.1f}" y="{y1:.1f}" width="{cw*0.64:.1f}" height="{max(1.2,y2-y1):.1f}" rx="1" class="f-{k}"></rect>')
        vh = random.uniform(4, 30)
        o.append(f'<rect x="{x-cw*0.32:.1f}" y="{h-vh:.1f}" width="{cw*0.64:.1f}" height="{vh:.1f}" class="f-{k}" opacity=".35"></rect>')
    ma = []
    for i in range(len(cs)):
        seg = [c[1] for c in cs[max(0, i-6):i+1]]; ma.append(sum(seg) / len(seg))
    d = "M" + " L".join(f"{i*cw+cw/2:.1f},{Y(m):.1f}" for i, m in enumerate(ma))
    o.append(f'<path d="{d}" fill="none" class="s-ac" stroke-width="1.4" opacity=".9"></path>')
    for spec, k in [(entry, "mu"), (tp, "up")]:
        if not spec: continue
        p, lab = spec; y = Y(p)
        o.append(f'<line x1="0" x2="{w-52}" y1="{y:.1f}" y2="{y:.1f}" class="s-{k}" stroke-dasharray="4 3" stroke-width="1"></line>')
        o.append(f'<rect x="4" y="{y-8:.1f}" width="78" height="16" rx="4" class="f-s2 s-{k}"></rect>'
                 f'<text x="43" y="{y+3.5:.1f}" text-anchor="middle" font-size="9.5" font-weight="600" class="f-{k}">{lab}</text>')
    y = Y(last)
    o.append(f'<line x1="0" x2="{w-52}" y1="{y:.1f}" y2="{y:.1f}" class="s-dn" stroke-width="1" opacity=".7"></line>'
             f'<rect x="{w-52}" y="{y-8:.1f}" width="52" height="16" rx="4" class="f-dn"></rect>'
             f'<text x="{w-26}" y="{y+3.5:.1f}" text-anchor="middle" font-size="9.5" font-weight="700" class="f-on-dn">{fmt(last, 1 if hi_p > 100 else 4)}</text>')
    o.append("</svg>")
    return "".join(o)

def seg(items, sel=0, sm=False, label=None):
    a = f' aria-label="{label}"' if label else ""
    s = f'<div class="seg{" sm" if sm else ""}" role="tablist"{a}>'
    for i, it in enumerate(items):
        s += f'<button type="button" role="tab" aria-selected="{"true" if i == sel else "false"}" class="{"on" if i == sel else ""}">{it}</button>'
    return s + "</div>"

def pills(items, sel=0):
    return '<div class="pills">' + "".join(
        f'<button type="button" class="pill{" on" if i == sel else ""}">{it}</button>' for i, it in enumerate(items)) + "</div>"

NAV = [("home", "Главная", "home"), ("assets", "Активы", "assets"), ("trade", "Торговля", "futures"), ("users", "Рефералы", "referrals"), ("wallet", "Кошелёк", "wallet")]
def nav(active):
    s = '<nav class="nav" aria-label="Основная навигация">'
    for i, (icn, lab, href) in enumerate(NAV):
        s += f'<a href="#{href}" class="{"on" if i == active else ""}"><span>{ic(icn, 21)}</span>{lab}</a>'
    return s + "</nav>"

def topbar(title, back="home", right=""):
    b = f'<a href="#{back}" class="ib" aria-label="Назад">{ic("back", 20)}</a>' if back else ""
    return f'<header class="topbar">{b}<h1 class="title">{title}</h1>{right}</header>'

def logo(size=40, isz=24):
    return (f'<div class="logo" aria-hidden="true" style="width:{size}px;height:{size}px;border-radius:{int(size*0.3)}px">'
            f'<svg width="{isz}" height="{isz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
            f'<path d="M3 13c2.5 4.5 7 6.5 11 5.5 3-.8 5-3.3 5.5-6"></path><path d="M19.5 12.5 22 8.5l-4 .8-1.5-3.8-1.6 4"></path><path d="M3 13c3-1 6-.8 9 .8"></path></svg></div>')

def qr(seed=5, n=21, size=72):
    """Декоративная заглушка QR. В продукте генерируйте настоящий QR из адреса (например, библиотекой qrcode)."""
    random.seed(seed); cells = []
    def finder(r, c):
        for R, C in ((0, 0), (0, n - 7), (n - 7, 0)):
            if R <= r < R + 7 and C <= c < C + 7:
                rr, cc = r - R, c - C
                return rr in (0, 6) or cc in (0, 6) or (2 <= rr <= 4 and 2 <= cc <= 4)
        return None
    for r in range(n):
        for c in range(n):
            f = finder(r, c)
            on = f if f is not None else random.random() < .48
            cells.append('<i></i>' if on else '<i class="o"></i>')
    return (f'<div class="qr" role="img" aria-label="QR-код (заглушка)" style="width:{size}px;height:{size}px;grid-template-columns:repeat({n},1fr);gap:0">'
            + "".join(cells) + "</div>")

def trade_row(sym, side, lev, rng, pnl, dt, share=True):
    k = "up" if side == "LONG" else "dn"
    pk = "dn" if pnl.startswith("−") else "up"
    sh = (f'<button type="button" class="ib bare" aria-label="Поделиться сделкой" style="margin-right:-10px;width:40px">{ic("share", 18)}</button>') if share else ""
    return (f'<div class="card tight row" style="gap:10px">{coin(sym, 38)}<div class="grow"><div class="b ellipsis">{sym}<span class="mu" style="font-weight:600">USDT</span></div>'
            f'<div class="row gap6" style="margin-top:3px"><span class="chip {k}">{side} {lev}</span><span class="lbl num ellipsis">{rng}</span></div></div>'
            f'<div class="num" style="text-align:right;flex:none"><div class="xb {pk}">{pnl}</div><div class="lbl t11">{dt}</div></div>{sh}</div>')

def stat(label, value, cls=""):
    return f'<div><div class="lbl t11">{label}</div><div class="b t13 num {cls}" style="margin-top:2px">{value}</div></div>'

def pills_fill(items, sel=0):
    return '<div class="pills" style="flex-wrap:nowrap">' + "".join(
        f'<button type="button" class="pill{" on" if i == sel else ""}" style="flex:1">{it}</button>' for i, it in enumerate(items)) + "</div>"
