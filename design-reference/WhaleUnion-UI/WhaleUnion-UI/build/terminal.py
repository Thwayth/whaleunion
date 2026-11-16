"""Торговый терминал v2 — по функциям текущего терминала WhaleUnion."""
from components import ic, coin, seg, candles, fmt, stat

def tf_row():
    tfs = "".join(f'<button type="button" class="{"on" if t == "15м" else ""}">{t}</button>' for t in ["1м", "5м", "15м", "1ч", "4ч", "1Д"])
    return (f'<div class="between"><div class="tf">{tfs}<button type="button" style="white-space:nowrap;display:inline-flex;align-items:center;gap:2px">Ещё {ic("chevd", 12)}</button></div>'
            f'<button type="button" class="ib" style="width:32px;height:32px;border-radius:9px;background:var(--s2)" aria-label="Во весь экран">{ic("expand", 15)}</button></div>')

def indicators():
    on = {"MA7", "MA14", "MA28", "BOLL"}
    return ('<div class="row gap6" style="flex-wrap:wrap">'
            f'<button type="button" class="chip line" style="font-size:10.5px;border:1px solid var(--bd);color:var(--tx)">Свечи {ic("chevd", 11)}</button>') + "".join(
        f'<button type="button" class="chip{" ac" if i in on else " line"}" style="font-size:10.5px;border:{"0" if i in on else "1px solid var(--bd)"}">{i}</button>'
        for i in ["MA7", "MA14", "MA28", "EMA12", "VWAP", "BOLL", "MACD", "RSI"]) + "</div>"

def pair_head():
    return (f'<div class="row">{coin("BTC", 38)}<div class="grow">'
            f'<a href="#pairs" class="h t18 row gap6 plain" style="font-weight:800!important">BTC/USDT <span class="mu">{ic("chevd", 16)}</span></a></div>'
            '<div class="num" style="text-align:right"><div class="h t22 dn">64 455,3</div><div class="t13 b dn">−0,43%</div></div></div>')

def top_bar(spot=False):
    return (f'<div class="row gap8"><div class="grow">{seg(["Фьючерсы", "Спот"], 1 if spot else 0)}</div>'
            f'<button type="button" class="ib" aria-label="Скрыть нижнее меню">{ic("chevd", 20)}</button>'
            f'<a href="#deposit" class="ib" aria-label="Пополнить">{ic("plus", 20)}</a></div>'
            '<div class="card tight between" style="padding:10px 14px"><span class="lbl t13">Баланс <b class="num" style="color:var(--tx)">3 308,60 USDT</b></span>'
            f'<a href="#deposit" class="chip ac" style="font-size:12px;padding:6px 10px">{ic("plus", 13, 2.4)}Пополнить</a></div>')

def stats_strip():
    s = '<div class="card tight g3 num" style="gap:10px 8px">'
    for l, v, k in [("24ч макс.", "65 210,0", ""), ("24ч мин.", "63 702,4", ""), ("Объём 24ч", "10,58M", ""),
                    ("Маркировка", "64 457,1", ""), ("Индекс", "64 461,8", ""), ("Фандинг 03:12:44", "+0,0100%", "ac")]:
        s += stat(l, v, k)
    return s + "</div>"

def chart_block():
    return ('<section class="card col gap10" aria-label="График" style="padding:12px 12px 10px;position:relative">'
            + tf_row() + indicators() +
            '<div class="ohlc num"><span>17:00</span><span>O <b>65 139,9</b></span><span>H <b>65 148,0</b></span><span>L <b>64 418,8</b></span><span>C <b>64 447,6</b></span><span>V <b>10,6M</b></span></div>'
            '<div>' + candles(w=358, h=230, entry=None, tp=None, last=64455.3, lo_p=63750, hi_p=65750, seed=11) + '</div>'
            '<div class="num between t11 mu" style="padding-right:52px"><span>05:00</span><span>08:00</span><span>11:00</span><span>14:00</span></div>'
            '<button type="button" class="now-btn">Сейчас</button></section>')

def orderbook():
    h = '<section class="card col gap8" aria-label="Стакан">'
    h += ('<div class="term-tabs sm"><button type="button" class="on">Стакан</button><button type="button">Сделки</button></div>'
          '<div class="between"><div class="group"><button type="button">0,1</button><button type="button" class="on">1</button><button type="button">10</button><button type="button">50</button></div>'
          f'<div class="group"><button type="button" class="on" aria-label="Стакан целиком">{ic("swap", 12)}</button><button type="button">B</button><button type="button">S</button></div></div>'
          '<div class="split" style="margin-top:2px"><div style="width:57%;background:var(--up)"></div><div class="grow" style="background:var(--dn)"></div></div>'
          '<div class="num between t11 b"><span class="up">Покупки 57%</span><span class="dn">Продажи 43%</span></div>'
          '<div class="ob3 t11 mu b" style="padding-top:0"><i></i><span>Цена, USDT</span><span>Кол-во, BTC</span><span>Сумма</span></div>')
    asks = [(64472.0, "2,488", "70,592", 70), (64471.0, "12,104", "68,104", 66), (64470.0, "17,902", "54,115", 52), (64469.0, "36,213", "36,213", 35)]
    bids = [(64468.0, "52,603", "52,603", 50), (64467.0, "18,721", "71,324", 68), (64466.0, "4,051", "75,375", 72), (64465.0, "9,880", "85,255", 82)]
    for p, q, s_, w in asks:
        h += f'<div class="ob3 ask num"><i style="width:{w}%"></i><span>{fmt(p)}</span><span>{q}</span><span>{s_}</span></div>'
    h += ('<div class="between" style="padding:8px 6px;border-top:1px solid var(--bd);border-bottom:1px solid var(--bd)">'
          '<div><div class="h num t20 up">64 468,6 ▲</div><div class="lbl t11 num">Mark 64 468,6</div></div>'
          '<div class="lbl num" style="text-align:right">Спред 1,0<br>0,0016%</div></div>')
    for p, q, s_, w in bids:
        h += f'<div class="ob3 bid num"><i style="width:{w}%"></i><span>{fmt(p)}</span><span>{q}</span><span>{s_}</span></div>'
    h += '<div class="lbl t11" style="text-align:center">Тап по цене — подставить в лимитный ордер</div></section>'
    return h

def bottom_tabs(active=0, counts=("", "", "22", "21")):
    names = ["Позиции", "Ордера", "Ист. ордеров", "История PnL"]
    return '<div class="term-tabs">' + "".join(
        f'<button type="button" class="{"on" if i == active else ""}">{n}{(" " + c) if c else ""}</button>' for i, (n, c) in enumerate(zip(names, counts))) + "</div>"

def trade_bar():
    return ('<div class="trade-bar"><button type="button" class="btn btn-long" data-open-order="long"><span class="t16">Лонг</span><small class="num">64 468,6 ▲</small></button>'
            '<button type="button" class="btn btn-short" data-open-order="short"><span class="t16">Шорт</span><small class="num">▼ 64 468,5</small></button></div>')

def position_card():
    h = (f'<div class="card hl col gap12"><div class="row gap10">{coin("BTC", 34)}<div class="grow row gap6"><span class="xb">BTCUSDT</span><span class="chip dn">SHORT 20×</span></div>'
         '</div>'
         '<div class="between" style="align-items:flex-end"><div><div class="lbl">Нереализ. PnL</div><div class="h num t28 up" style="letter-spacing:-.02em">+5,68 <span class="t13 mu">USDT</span></div></div>'
         '</div><div class="g3 num" style="gap:10px 8px">')
    for l, v, k in [("Размер", "0,0156 BTC", ""), ("Вход", "64 819,0", ""), ("Маркировка", "64 455,3", ""), ("Маржа", "50,24 USDT", ""), ("Ликвидация", "67 990,4", "dn"), ("TP / SL", "—", "")]:
        h += stat(l, v, k)
    h += ('</div><div class="g2" style="gap:8px">'
          '<button type="button" class="btn btn-sec sm" style="border-radius:var(--rs);min-height:44px" data-open-close="">Закрыть часть</button>'
          '<button type="button" class="btn btn-out-dn sm" style="border-radius:var(--rs);min-height:44px">Закрыть</button></div></div>')
    return h

def s_futures2():
    h = '<div class="screen with-bar">' + top_bar() + pair_head()
    h += '<div class="term-tabs"><button type="button" class="on">График</button><button type="button">Обзор</button><button type="button">Глубина</button><button type="button">Инфо</button></div>'
    h += chart_block() + orderbook()
    h += '<section class="col gap10" aria-label="Позиции и ордера">' + bottom_tabs(0)
    h += (f'<div class="card col gap8" style="align-items:center;text-align:center;padding:26px"><span class="tile-ic neutral" style="color:var(--mu)">{ic("layers", 20)}</span>'
          '<div class="b">Нет открытых позиций</div><div class="lbl">Нажмите «Лонг» или «Шорт», чтобы открыть сделку</div></div></section></div>')
    return ("futures", "Торговля · Фьючерсы", h + trade_bar(), 2)

def s_positions():
    h = '<div class="screen with-bar">' + pair_head()
    h += '<section class="col gap10" aria-label="Позиции и ордера">' + bottom_tabs(0, ("1", "1", "22", "21")) + position_card()
    h += '<div class="lbl b" style="letter-spacing:.06em;text-transform:uppercase;margin-top:4px">Ордера · 1</div>'
    h += ('<div class="card tight col gap10"><div class="row gap8"><span class="b">BTCUSDT</span><span class="chip up">LONG 10×</span><span class="chip line">Лимитный</span><span class="grow"></span><span class="lbl t11">16:58</span></div>'
          '<div class="g3 num" style="gap:8px">' + stat("Цена", "63 900,0") + stat("Объём", "0,0039 BTC") + stat("Исполнено", "0%") + '</div>'
          '<button type="button" class="btn btn-out-dn sm btn-block" style="border-radius:var(--rs)">Отменить</button></div>')
    h += '<div class="lbl b" style="letter-spacing:.06em;text-transform:uppercase;margin-top:4px">История PnL · 21</div>'
    for c, side, lev, rng, pnl, dt in [("ICP", "LONG", "10×", "2,33 → 2,90", "+242,98", "14 нояб, 16:54"), ("APT", "SHORT", "50×", "0,6032 → 0,5500", "+741,54", "7 нояб, 16:03"), ("AKE", "LONG", "20×", "0,006 → 0,006", "−7,99", "7 нояб, 15:53")]:
        k = "up" if side == "LONG" else "dn"; pk = "dn" if pnl.startswith("−") else "up"
        h += (f'<div class="card tight row" style="gap:10px">{coin(c, 34)}<div class="grow"><div class="b">{c}<span class="mu" style="font-weight:600">USDT</span></div>'
              f'<div class="row gap6" style="margin-top:3px"><span class="chip {k}">{side} {lev}</span><span class="lbl num ellipsis">{rng}</span></div></div>'
              f'<div class="num" style="text-align:right;flex:none"><div class="xb {pk}">{pnl}</div><div class="lbl t11">{dt}</div></div></div>')
    h += '</section></div>'
    return ("futures-positions", "Торговля · Позиции, ордера, история", h + trade_bar(), 2)

def behind():
    return '<div class="screen" style="pointer-events:none">' + top_bar() + pair_head() + chart_block() + '</div>'

def order_panel(limit=False, tpsl=False, empty=False, side="long"):
    lev_val = 10
    p = (f'<div class="grabber"></div><div class="between"><div class="h t18">BTC/USDT</div>'
         f'<button type="button" class="ib" aria-label="Закрыть" data-close-sheet="">{ic("close", 18)}</button></div>'
         f'<div class="side"><button type="button" class="long{" on" if side == "long" else ""}">Лонг</button><button type="button" class="short{" on" if side == "short" else ""}">Шорт</button></div>'
         + seg(["Рыночный", "Лимитный", "Условный"], 1 if limit else 0, True))
    if limit:
        p += ('<div class="field"><label for="o-price">Цена, USDT</label><div class="input"><input id="o-price" value="63 900,0" inputmode="decimal">'
              '</div></div>')
    p += (f'<div><div class="between" style="align-items:baseline"><label for="o-lev" class="lbl t13">Плечо</label><span><span class="num h t20">{lev_val}×</span> <span class="lbl">· max 500×</span></span></div>'
          f'<input id="o-lev" class="range" type="range" min="1" max="500" value="{lev_val}" style="--p:{(lev_val-1)/499*100:.1f}%">'
          '<div class="lev-presets" style="margin-top:4px">' + "".join(
              f'<button type="button" class="{"on" if x == lev_val else ""}">{x}×</button>' for x in [100, 125, 150, 200, 300, 500]) + '</div></div>')
    p += ('<div class="field"><div class="between" style="margin-bottom:6px"><span class="lbl t13">Размер</span>'
          '<div class="unitsw"><button type="button">Стоимость</button><button type="button" class="on">Маржа</button><button type="button">BTC</button></div></div>'
          f'<div class="input big"><input aria-label="Маржа, USDT" placeholder="мин. 5 USDT маржи"{"" if empty else " value=\"25,00\""} inputmode="decimal"><span class="unit-l mu b">USDT</span></div>'
          '<div class="lbl num" style="margin-top:6px">Доступно: 3 308,60 USDT</div></div>')
    p += '<div class="g4" style="gap:6px">' + "".join(f'<button type="button" class="btn btn-sec sm" style="border-radius:var(--rs);background:transparent">{x}</button>' for x in ["25%", "50%", "75%", "100%"]) + '</div>'
    p += (f'<label class="consent" for="o-ro" style="padding:2px 0"><input type="checkbox" id="o-ro"{" checked=\"\"" if limit else ""}><span class="box" aria-hidden="true">{ic("check", 16, 3)}</span>'
          '<span class="t13">Только сокращение <span class="lbl">— ордер не увеличит позицию</span></span></label>')
    p += f'<div class="between"><span class="b">TP / SL</span><button type="button" class="toggle{" on" if tpsl else ""}" role="switch" aria-checked="{"true" if tpsl else "false"}" aria-label="TP/SL"></button></div>'
    if tpsl:
        p += '<div class="g2" style="gap:8px">'
        for lab, v, k in [("Тейк-профит, цена", "66 000,0", "up"), ("Стоп-лосс, цена", "63 200,0", "dn")]:
            p += f'<div class="inset"><div class="lbl t11 {k}">{lab}</div><div class="num xb t16" style="margin-top:2px">{v}</div></div>'
        p += '</div>'
    if empty:
        rows = [("Стоимость", "—", ""), ("Маржа", "—", ""), ("Ликвидация ≈", "—", ""), ("Комиссия", "—", "")]
    else:
        rows = [("Стоимость", "250,00 USDT", ""), ("Маржа", "25,00 USDT", ""),
                ("Ликвидация ≈", "58 160,2", "dn"), ("Комиссия", "0,10 USDT", "")]
    p += '<div class="inset col gap8 t13 num">' + "".join(
        f'<div class="between"><span class="mu">{l}</span><span class="b {k}">{v}</span></div>' for l, v, k in rows) + '</div>'
    if empty:
        p += '<div class="err">Введите размер — минимум 5 USDT маржи</div>'
    cls = "btn-long" if side == "long" else "btn-short"
    txt = "Открыть лонг" if side == "long" else "Открыть шорт"
    sub = "" if empty else f'<small class="num">{"лимит 63 900,0 · " if limit else ""}25 USDT × {lev_val}</small>'
    p += f'<button type="button" class="btn {cls} lg btn-block"{" disabled=\"\"" if empty else ""}><span class="t16">{txt}</span>{sub}</button>'
    return p

def sheet(panel, key):
    return f'<div class="tsheet" data-sheet="{key}"><div class="coach-dim" data-close-sheet=""></div><div class="panel">{panel}</div></div>'

def close_panel():
    return (f'<div class="grabber"></div><div class="between"><div><div class="h t18">Закрыть часть позиции</div><div class="lbl">BTCUSDT · SHORT 20× · 0,0156 BTC</div></div>'
            f'<button type="button" class="ib" aria-label="Закрыть" data-close-sheet="">{ic("close", 18)}</button></div>'
            '<div><div class="between" style="align-items:baseline"><span class="lbl t13">Сколько закрыть</span><span class="num h t20">50%</span></div>'
            '<input class="range" type="range" min="25" max="100" step="25" value="50" aria-label="Доля позиции" style="--p:33.3%"></div>'
            '<div class="g4" style="gap:6px">' + "".join(
                f'<button type="button" class="btn sm {"btn-pri" if x == "50%" else "btn-sec"}" style="border-radius:var(--rs)">{x}</button>' for x in ["25%", "50%", "75%", "100%"]) + '</div>'
            '<div class="inset between t13 num"><span class="mu">Будет закрыто</span><span class="b">0,0078 BTC</span></div>'
            '<button type="button" class="btn btn-pri lg btn-block">Закрыть 50%</button>')

def s_order_market():
    return ("order-market", "Ордер · Лонг, рыночный", behind() + sheet(order_panel(), "order"), 2)

def s_order_limit():
    return ("order-limit", "Ордер · лимитный + TP/SL", behind() + sheet(order_panel(limit=True, tpsl=True, side="short"), "order"), 2)

def s_order_empty():
    return ("order-empty", "Ордер · не введён размер", behind() + sheet(order_panel(empty=True), "order"), 2)

def s_close():
    return ("close-position", "Закрытие позиции частично", behind() + sheet(close_panel(), "close"), 2)

def spa_sheets():
    return sheet(order_panel(), "order") + sheet(close_panel(), "close")

def canvas_screens():
    return [s_futures2(), s_positions(), s_order_market(), s_order_limit(), s_order_empty(), s_close()]
