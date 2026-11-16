"""Онбординг «Ваш личный океан», подсказки на страницах и Справка."""
from components import ic, coin, logo, seg

N = 8

def bubbles():
    spec = [(8, 10, 0), (22, 6, 2.2), (37, 14, 4.1), (55, 8, 1.1), (68, 12, 3.3), (82, 7, 5.2), (92, 10, 0.7)]
    return "".join(f'<span class="bub" aria-hidden="true" style="left:{l}%;width:{s}px;height:{s}px;animation-delay:{d}s"></span>' for l, s, d in spec)

def bars(i):
    out = '<div class="ob-bars" aria-hidden="true">'
    for k in range(N):
        cls = "done" if k < i else ("cur" if k == i else "")
        out += f'<i class="{cls}">' + ('<span></span>' if k == i else "") + '</i>'
    return out + "</div>"

# ---------------------------------------------------------------- иллюстрации
TAIL = ("M114 206 C 112 180 110 156 112 134 C 92 124 62 104 34 64 C 62 74 94 86 114 100 L 120 108 L 126 100 "
        "C 146 86 178 74 206 64 C 178 104 148 124 128 134 C 130 156 128 180 126 206 Z")

def art_welcome():
    rip = "".join(f'<span class="ripple" style="left:30px;top:168px;width:180px;height:40px;animation-delay:{d}s"></span>' for d in (0, 1, 2))
    return (f'<div class="ob-stage">{bubbles()}<div class="center"><div style="position:relative;width:240px;height:240px">{rip}'
            '<svg class="a-float" width="240" height="240" viewBox="0 0 240 240" aria-hidden="true" style="position:absolute;inset:0">'
            f'<path d="{TAIL}" pathLength="1" class="draw s-ac f-acs" stroke-width="3" stroke-linejoin="round"></path>'
            '<path d="M14 214 Q 44 204 74 214 T 134 214 T 194 214 T 254 214" fill="none" class="s-ac flow" stroke-width="2" opacity=".5"></path></svg>'
            '</div></div><div style="position:absolute;left:0;right:0;bottom:18px;display:flex;justify-content:center">'
            '<span class="chip ac" style="font-size:12px;padding:6px 12px">Ваш кошелёк · Ваш кит · Ваши правила</span></div></div>')

def art_balance():
    steps = ["Пополнить", "Сеть", "Адрес", "Перевод"]
    st = ""
    for k, s in enumerate(steps):
        if k: st += f'<span class="mu a-pop" style="animation-delay:{0.3 + k*0.35 - 0.15:.2f}s">→</span>'
        st += f'<span class="chip line a-pop" style="font-size:12px;padding:6px 10px;color:var(--tx);animation-delay:{0.3 + k*0.35:.2f}s">{s}</span>'
    return (f'<div class="ob-stage">{bubbles()}'
            '<div style="position:absolute;left:50%;top:34px;margin-left:-17px;animation:ob-drop 3s ease-in infinite">' + coin("USDT", 34) + '</div>'
            '<div class="ob-mini a-float" style="position:absolute;left:44px;right:44px;top:96px">'
            '<div class="between"><span class="lbl">Общий баланс</span><span class="chip up">▲ 0,35%</span></div>'
            '<div class="h num" style="font-size:28px;margin-top:6px">3 412<span class="mu" style="font-size:18px">,46</span> <span class="mu t12">USDT</span></div>'
            '<div class="bar" style="margin-top:10px;height:6px"><i style="width:47%"></i></div>'
            '<div class="g3" style="gap:6px;margin-top:12px">'
            f'<span class="act pri" style="font-size:10px"><span style="width:40px;height:40px;border-radius:12px">{ic("plus", 18, 2.2)}</span>Пополнить</span>'
            f'<span class="act" style="font-size:10px"><span style="width:40px;height:40px;border-radius:12px">{ic("up", 17)}</span>Вывести</span>'
            f'<span class="act" style="font-size:10px"><span style="width:40px;height:40px;border-radius:12px">{ic("history", 17)}</span>История</span></div></div>'
            f'<div class="row" style="position:absolute;left:0;right:0;bottom:22px;justify-content:center;gap:6px">{st}</div></div>')

def candle_bars(n=14, h=120, w=10, gap=6, seed=None):
    hs = [(40, 10, 1), (55, 14, 1), (35, 30, 0), (62, 20, 1), (48, 36, 0), (70, 26, 1), (80, 30, 1), (52, 52, 0), (66, 44, 1), (88, 40, 1), (60, 70, 0), (74, 58, 1), (96, 50, 1), (84, 74, 0)]
    out = f'<div aria-hidden="true" style="display:flex;align-items:flex-end;gap:{gap}px;height:{h}px">'
    for k, (hh, off, up) in enumerate(hs[:n]):
        out += (f'<i style="display:block;width:{w}px;height:{hh*h/130:.0f}px;margin-bottom:{off*h/130:.0f}px;border-radius:2px;'
                f'background:var(--{"up" if up else "dn"});transform-origin:bottom;animation:ob-grow 5s ease-in-out infinite;animation-delay:{k*0.08:.2f}s"></i>')
    return out + "</div>"

def art_chart():
    tf = "".join(f'<span style="flex:1;text-align:center;position:relative;z-index:1;font-size:11px;font-weight:700;padding:5px 0">{t}</span>' for t in ["1м", "15м", "1ч", "4ч"])
    return (f'<div class="ob-stage">{bubbles()}<div class="ob-mini" style="position:absolute;left:22px;right:22px;top:28px">'
            '<div class="between"><span class="b">BTC/USDT</span><span class="num xb dn">64 045,6</span></div>'
            f'<div style="position:relative;display:flex;margin-top:10px;background:var(--s2);border-radius:9px;padding:2px">'
            '<span style="position:absolute;left:2px;top:2px;bottom:2px;width:calc(25% - 1px);border-radius:7px;background:var(--seg-on);animation:ob-pill 8s ease-in-out infinite"></span>'
            f'{tf}</div><div style="position:relative;margin-top:12px">{candle_bars(14, 130, 12, 7)}'
            '<svg width="100%" height="130" viewBox="0 0 300 130" preserveAspectRatio="none" aria-hidden="true" style="position:absolute;inset:0">'
            '<path d="M4 110 C 40 100 60 92 90 86 S 150 70 180 62 S 240 40 296 30" pathLength="1" fill="none" class="draw s-ac" stroke-width="2"></path></svg></div></div>'
            '<div class="ob-mini" style="position:absolute;left:52px;right:52px;bottom:24px;padding:8px 12px">'
            '<div class="between num t12"><span class="dn b">64 048,1</span><span class="mu">0,318</span></div>'
            '<div class="between num t12" style="position:relative;margin-top:4px"><span class="up b" style="position:relative">64 045,6'
            '<span class="tapdot" style="left:10px;top:-10px"></span></span><span class="mu">0,211</span></div>'
            '<div class="lbl t11" style="margin-top:6px">Тап по цене → в лимитный ордер</div></div></div>')

def art_deal():
    return (f'<div class="ob-stage">{bubbles()}<div class="g2" style="position:absolute;left:24px;right:24px;top:30px;gap:10px">'
            '<span class="btn btn-long" style="position:relative;overflow:visible"><span class="t16">Лонг</span><small>▲ рост</small>'
            '<span class="tapdot" style="left:50%;top:50%;margin:-17px 0 0 -17px;background:#fff"></span></span>'
            '<span class="btn btn-short"><span class="t16">Шорт</span><small>▼ падение</small></span></div>'
            '<div class="ob-mini" style="position:absolute;left:14px;right:14px;bottom:-1px;border-radius:22px 22px 0 0;padding:10px 16px 18px;animation:ob-sheet 6s ease-in-out infinite">'
            '<div class="grabber" style="margin:0 auto 10px"></div>' + seg(["Рыночный", "Лимитный"], 0, True) +
            '<div class="between t13" style="margin-top:12px"><span class="mu">Сумма</span><span class="num b">500 USDT</span></div>'
            '<div class="between t13" style="margin-top:8px"><span class="mu">Плечо</span><span class="num b">20×</span></div>'
            '<div class="bar" style="height:5px;margin-top:6px"><i style="animation:ob-fillw 6s ease-in-out infinite"></i></div>'
            '<div class="between t13" style="margin-top:10px"><span class="mu">Ликвидация</span><span class="num b dn">≈ 61 012,3</span></div>'
            '<span class="btn btn-long btn-block" style="min-height:44px;margin-top:12px;flex-direction:row">Открыть</span></div></div>')

def art_protect():
    return (f'<div class="ob-stage">{bubbles()}'
            '<svg width="100%" height="380" viewBox="0 0 358 380" preserveAspectRatio="none" aria-hidden="true" style="position:absolute;inset:0">'
            '<rect x="0" y="290" width="358" height="90" class="f-dns"></rect>'
            '<line x1="0" x2="358" y1="80" y2="80" class="s-up" stroke-dasharray="6 5" stroke-width="1.5"></line>'
            '<line x1="0" x2="358" y1="180" y2="180" class="s-mu" stroke-dasharray="3 4" stroke-width="1"></line>'
            '<line x1="0" x2="358" y1="240" y2="240" class="s-dn" stroke-dasharray="6 5" stroke-width="1.5"></line>'
            '<path d="M0 190 C 40 170 60 200 90 176 S 140 130 170 150 S 220 210 250 190 S 300 120 358 110" pathLength="1" fill="none" class="draw s-ac" stroke-width="2.5"></path>'
            '</svg>'
            '<span class="chip up" style="background:var(--s1);border:1px solid var(--bd);position:absolute;left:14px;top:68px">TP · цель</span>'
            '<span class="chip" style="background:var(--s1);border:1px solid var(--bd);position:absolute;left:14px;top:168px">Вход</span>'
            '<span class="chip dn" style="background:var(--s1);border:1px solid var(--bd);position:absolute;left:14px;top:228px">SL · стоп</span>'
            '<span class="chip dn" style="position:absolute;left:14px;top:318px;background:transparent">Зона ликвидации</span>'
            '<span style="position:absolute;right:56px;top:172px;width:16px;height:16px;border-radius:50%;background:var(--ac);box-shadow:0 0 0 6px var(--ac-soft);animation:ob-price 6s ease-in-out infinite"></span>'
            f'<span class="a-float" style="position:absolute;right:20px;top:20px;width:56px;height:56px;border-radius:18px;background:var(--bg);border:1px solid var(--bd);display:flex;align-items:center;justify-content:center;color:var(--up)">{ic("shield", 28, 2)}</span>'
            '</div>')

def art_positions():
    tabs = "".join(f'<span style="flex:1;text-align:center;font-size:12px;font-weight:700;padding:8px 0">{t}</span>' for t in ["Позиции", "Ордера", "История PnL"])
    pct = "".join(f'<span class="chip line" style="justify-content:center;font-size:12px;padding:6px 0;animation:ob-hl 4s ease-in-out infinite;animation-delay:{k}s">{p}</span>'
                  for k, p in enumerate(["25%", "50%", "75%", "100%"]))
    return (f'<div class="ob-stage">{bubbles()}<div class="ob-mini a-float" style="position:absolute;left:20px;right:20px;top:40px">'
            f'<div style="position:relative;display:flex;border-bottom:1px solid var(--bd)">{tabs}'
            '<span style="position:absolute;left:0;bottom:-1px;width:33.33%;height:2px;background:var(--ac);animation:ob-under 9s ease-in-out infinite"></span></div>'
            f'<div class="row gap8" style="margin-top:12px">{coin("BTC", 30)}<span class="b">BTCUSDT</span><span class="chip dn">SHORT 20×</span></div>'
            '<div class="between" style="margin-top:10px;align-items:flex-end"><div><div class="lbl">PnL</div><div class="h num up" style="font-size:26px">+5,68</div></div>'
            '<span class="chip up">ROE +11,31%</span></div>'
            '<div class="lbl" style="margin-top:12px">Закрыть часть позиции</div>'
            f'<div class="g4" style="gap:6px;margin-top:6px">{pct}</div></div></div>')

def art_bot():
    rip = "".join(f'<span class="ripple" style="left:0;top:0;width:96px;height:96px;animation-delay:{d}s"></span>' for d in (0, 1, 2))
    cards = ""
    for c, m, best in [("LINK", "160,80", True), ("GRT", "129,47", False), ("GOAT", "146,46", False), ("LINK", "160,80", True)]:
        b = '<span class="chip gold">★ лучший</span>' if best else ""
        cards += (f'<div class="row gap8" style="height:76px;padding:0 4px">{coin(c, 32)}<div class="grow"><div class="row gap6"><span class="b">{c}/USDT</span><span class="chip up">LONG</span></div>'
                  f'<div class="lbl t11" style="margin-top:2px">TP/SL внутри сетапа</div></div>{b}<span class="num b">{m}</span></div>')
    return (f'<div class="ob-stage">{bubbles()}<div style="position:absolute;left:50%;top:30px;margin-left:-48px;width:96px;height:96px">{rip}'
            f'<span style="position:absolute;inset:0;border-radius:50%;background:var(--bg);border:1px solid var(--ac-line);display:flex;align-items:center;justify-content:center;color:var(--ac)">{ic("bot", 42, 1.6)}</span></div>'
            '<div class="ob-mini" style="position:absolute;left:20px;right:20px;top:150px;height:96px;padding:10px 12px;overflow:hidden">'
            f'<div style="animation:ob-cards 9s ease-in-out infinite">{cards}</div></div>'
            f'<span class="btn btn-pri shimmer" style="position:absolute;left:40px;right:40px;bottom:30px">{ic("spark", 18, 2)}Авто-выбор сетапа</span></div>')

def art_more():
    tiles = [("bell", "Алерты на цену", "колокольчик в шапке", "animation:ob-swing 2.6s ease-in-out infinite;transform-origin:50% 10%"),
             ("gift", "Рефералы", "20 USDT за друга", ""), ("chat", "Поддержка", "ответим в боте", ""),
             ("chevd", "Скрыть меню", "кнопка ↓ в торговле", "animation:ob-float 2.4s ease-in-out infinite")]
    t = ""
    for k, (icn, a, b, anim) in enumerate(tiles):
        t += (f'<div class="ob-mini a-pop" style="animation-delay:{0.15 + k*0.15:.2f}s;padding:14px"><span class="tile-ic" style="width:40px;height:40px"><span style="display:flex;{anim}">{ic(icn, 20)}</span></span>'
              f'<div class="b" style="margin-top:10px">{a}</div><div class="lbl t11">{b}</div></div>')
    return f'<div class="ob-stage">{bubbles()}<div class="g2" style="position:absolute;left:20px;right:20px;top:50%;transform:translateY(-50%);gap:10px">{t}</div></div>'

SLIDES = [
  (art_welcome, "Добро пожаловать в ваш личный океан", "WhaleUnion — это крипто-терминал внутри Telegram: <b>баланс, график, сделки и бот</b> в одном месте. За пару минут покажем, где что лежит."),
  (art_balance, "Баланс и кошелёк", "На главной виден баланс USDT. Вкладка <b>«Кошелёк»</b> справа от «Рефералы»: пополнить, вывести и история. «Пополнить» → сеть → перевод на адрес."),
  (art_chart, "График и рынок", "Во <b>«Торговле»</b> — график, стакан и лента. Меняйте таймфрейм, тип (свечи, линия, Heikin), индикаторы. Тап по цене в стакане подставит её в лимитный ордер."),
  (art_deal, "Как открыть сделку", "Нажмите <b>«Лонг»</b>, если ждёте рост, или <b>«Шорт»</b>, если падение. В шторке выберите рыночный или лимитный ордер, введите сумму и плечо. Проверьте цену ликвидации и нажмите «Открыть»."),
  (art_protect, "Защита сделки", "Плечо увеличивает и прибыль, и убыток. При движении цены против вас позиция может быть ликвидирована — вы потеряете маржу этой сделки. <b>TP/SL</b> помогают зафиксировать цель и ограничить убыток."),
  (art_positions, "Позиции и история", "Внизу терминала — вкладки «Позиции», «Ордера», «История PnL». Там открытые сделки, лимитные ордера и закрытые результаты. Закрыть позицию можно <b>частично (25–100%)</b> или полностью."),
  (art_bot, "Торговый бот", "На главной — торговый бот. <b>Авто-выбор лучшего сетапа</b> или ручной выбор. Бот открывает сделки по вашему балансу с TP/SL внутри сетапа."),
  (art_more, "Ещё полезное", "Алерты на цену — колокольчик в шапке торговли. Рефералы — вкладка «Рефералы». Поддержка — в боте. Скрыть нижнее меню на торговле — кнопка ↓ в заголовке."),
]

def slide_body(i, active=True):
    art, title, text = SLIDES[i]
    return (f'<div class="ob-slide{" active" if active else ""}" data-i="{i}" style="flex-direction:column;gap:14px">{art()}'
            f'<div><div class="ob-num num">{i+1:02d} / {N:02d}</div><h1 class="ob-title">{title}</h1><p class="ob-text">{text}</p></div></div>')

def ob_shell(i, inner, last):
    return (f'<div class="onb">{bars(i)}<div class="ob-top"><span class="ob-kicker">Ваш личный океан</span>'
            '<button type="button" class="ob-skip" data-ob-skip="">Пропустить</button></div>'
            f'{inner}<div class="ob-foot"><button type="button" class="btn btn-pri lg btn-block" data-ob-next="">{"Начать" if last else "Далее"}</button></div></div>')

def s_onboarding_slide(i):
    return (f"onboarding-{i+1}", f"Обучение · {SLIDES[i][1]}", ob_shell(i, slide_body(i), i == N - 1), None)

def s_onboarding_all():
    inner = "".join(slide_body(i, i == 0) for i in range(N))
    return ("onboarding", "Обучение", ob_shell(0, inner, False), None)

# ---------------------------------------------------------------- подсказки на страницах
def prev_home():
    return ('<div class="ob-mini a-float" style="width:250px"><div class="lbl">Общий баланс</div>'
            '<div class="h num" style="font-size:24px;margin-top:4px">3 412<span class="mu" style="font-size:16px">,46</span> <span class="mu t12">USDT</span></div>'
            '<svg width="100%" height="40" viewBox="0 0 220 40" preserveAspectRatio="none" aria-hidden="true" style="margin-top:6px">'
            '<path d="M2 34 C 30 30 40 22 70 24 S 110 12 140 16 S 190 4 218 6" pathLength="1" fill="none" class="draw s-ac" stroke-width="2.5"></path></svg></div>')

def prev_assets():
    return (f'<div class="ob-mini a-float row gap10" style="width:270px">{coin("USDT", 34)}<div class="grow"><div class="lbl t11">USDT</div><div class="h num t18">0,00</div></div>'
            '<span class="btn btn-pri sm" style="position:relative;overflow:visible">Пополнить<span class="tapdot" style="left:50%;top:50%;margin:-17px 0 0 -17px;background:#fff"></span></span></div>')

def prev_futures():
    return f'<div class="a-float">{candle_bars(9, 90, 14, 6)}</div>'

def prev_referrals():
    return ('<div style="position:relative"><div class="ob-mini row gap8" style="width:280px"><span class="grow t12 b ellipsis num">t.me/WhaleUniobot?start=ref_…</span>'
            f'<span class="ib" style="width:36px;height:36px;position:relative;overflow:visible">{ic("copy", 16)}<span class="tapdot" style="left:1px;top:1px"></span></span></div>'
            '<span class="chip up a-float" style="position:absolute;right:-6px;top:-30px;font-size:13px;padding:6px 10px">+20 USDT</span></div>')

def prev_wallet():
    st = ""
    for k, s in enumerate(["Пополнить", "Сеть", "Адрес", "Перевод"]):
        if k: st += f'<span class="mu a-pop" style="animation-delay:{0.2 + k*0.3 - 0.1:.2f}s">→</span>'
        st += f'<span class="chip line a-pop" style="font-size:12px;padding:6px 10px;color:var(--tx);animation-delay:{0.2 + k*0.3:.2f}s">{s}</span>'
    return f'<div class="row" style="gap:6px">{st}</div>'

COACH = {
  "home": (prev_home, "Главная", "Баланс, прибыль и торговый бот.", "Сверху — общий баланс и изменение за сутки, ниже — быстрые действия, торговый бот и последние сделки.", ["График баланса", "24ч / 7д / 30д"]),
  "assets": (prev_assets, "Активы", "Ваш баланс и монеты.", "Здесь видно, сколько USDT на счёте, какие монеты есть и включён ли WhaleList. Нажмите «Пополнить», чтобы добавить средства.", ["Пополнить", "сеть", "адрес", "перевод"]),
  "futures": (prev_futures, "Торговля", "Фьючерсы и спот по вашему балансу.", "Выберите пару, сторону и размер. На графике можно приблизить свечи и тапнуть, чтобы поставить тейк.", ["Пара", "Лонг или Шорт", "сумма и плечо", "Открыть"]),
  "referrals": (prev_referrals, "Рефералы", "20 USDT за каждого друга.", "Отправьте ссылку другу. Когда он пополнит баланс реальным депозитом, вам начислят 20 USDT.", ["Пригласить", "выбрать чат", "отправить"]),
  "wallet": (prev_wallet, "Кошелёк", "Пополнение, вывод и история.", "Все движения USDT в одном месте: пополнения, выводы и начисления. Один баланс для спота, фьючерсов и бота.", ["Пополнить", "сеть", "адрес", "перевод"]),
}

def coach_html(key, open_steps=False):
    prev, title, sub, text, steps = COACH[key]
    st = "".join((f'<i>→</i>' if k else "") + f'<span>{s}</span>' for k, s in enumerate(steps))
    op = ' open=""' if open_steps else ""
    return (f'<div class="coach" data-coach="{key}" role="dialog" aria-label="Подсказка: {title}"><div class="coach-dim" data-coach-ok=""></div>'
            f'<div class="coach-sheet"><div class="grabber"></div><div class="coach-prev">{prev()}</div>'
            f'<div><h2 class="h t22">{title}</h2><div class="b" style="margin-top:2px">{sub}</div><p class="lbl t13" style="margin-top:8px;line-height:1.5">{text}</p></div>'
            f'<details{op}><summary>Как нажимать <span class="mu">{ic("chevd", 16)}</span></summary><div class="steps">{st}</div></details>'
            '<button type="button" class="btn btn-pri lg btn-block" data-coach-ok="">Понятно</button></div></div>')

# ---------------------------------------------------------------- справка
HELP = [
  ("home", "Главная", "home", ["Баланс USDT", "Прибыль и убыток", "Открытые позиции", "Сделки за сегодня", "Торговый бот", "WhaleList"]),
  ("assets", "Активы", "assets", ["Портфель", "Пополнить USDT", "WhaleList", "Кошелёк и подключения"]),
  ("trade", "Торговля", "futures", ["Фьючерсы и спот", "Выбор пары", "Скрыть нижнее меню"]),
  ("chart", "График", "futures", ["Таймфреймы", "Свечи / линия / Heikin", "Индикаторы", "Автомасштаб", "Полный экран"]),
  ("layers", "Стакан", "futures", ["Глубина", "Лента", "Группировка цен", "Покупки / продажи"]),
  ("target", "Сделка", "futures", ["Лонг и шорт", "Рыночный и лимитный", "Плечо и маржа", "TP / SL", "Цена ликвидации"]),
  ("history", "Позиции", "futures", ["Позиции", "Ордера", "История PnL", "Частичное закрытие"]),
  ("bot", "Торговый бот", "bot", ["Авто-выбор сетапа", "Ручной выбор", "История и статистика"]),
  ("users", "Рефералы", "referrals", ["Твоя ссылка", "Квалификация друга", "Начисления"]),
  ("wallet", "Кошелёк", "wallet", ["Пополнение", "Вывод", "История транзакций"]),
]
STORY = [("spark", "Старт"), ("wallet", "Баланс"), ("chart", "График"), ("target", "Сделка"), ("shield", "Защита"), ("history", "Позиции"), ("bot", "Бот"), ("bell", "Полезное")]

def s_help():
    h = '<div class="screen no-nav">'
    h += f'<header class="topbar"><a href="#home" class="ib" aria-label="Назад">{ic("back", 20)}</a><span class="grow lbl b" style="letter-spacing:.08em;text-transform:uppercase">Справка</span></header>'
    h += ('<section class="card hl col gap12" style="padding:18px;overflow:hidden;position:relative">'
          f'<svg width="150" height="150" viewBox="0 0 240 240" aria-hidden="true" style="position:absolute;right:-26px;top:-18px;opacity:.5"><path d="{TAIL}" class="s-ac f-acs" stroke-width="3" fill-opacity=".6"></path></svg>'
          '<h1 class="h t28" style="max-width:240px;line-height:1.12">Как пользоваться WhaleUnion</h1>'
          '<p class="lbl t13" style="max-width:250px">Краткое обучение и полный список возможностей.</p>'
          f'<a href="#onboarding" class="btn btn-pri btn-block" data-slide="0">{ic("refresh", 18)}Пройти обучение снова</a></section>')
    h += '<div class="stories" aria-label="Обучение по темам">'
    for k, (icn, lab) in enumerate(STORY):
        h += f'<a href="#onboarding" data-slide="{k}" class="story{" seen" if k < 2 else ""}"><span class="st-ring"><span>{ic(icn, 22)}</span></span>{lab}</a>'
    h += '</div>'
    h += f'<div class="input" style="min-height:48px"><span class="mu">{ic("search", 18)}</span><input placeholder="Поиск по справке" aria-label="Поиск по справке"></div>'
    for icn, title, href, items in HELP:
        h += (f'<section class="card help-sec"><div class="row gap10"><span class="tile-ic" style="width:34px;height:34px">{ic(icn, 18)}</span>'
              f'<h2 class="h t16 grow">{title}</h2><a href="#{href}" class="t12">Открыть</a></div><div class="items">'
              + "".join(f'<a href="#{href}">{it}</a>' for it in items) + '</div></section>')
    h += (f'<section class="card row gap12"><span class="tile-ic" style="width:44px;height:44px">{ic("chat", 22)}</span><div class="grow"><div class="b">Не нашли ответ?</div><div class="lbl">Поддержка ответит в боте</div></div>'
          '<button type="button" class="btn btn-pri sm">Написать</button></section></div>')
    return ("guide", "Справка", h, None)
