"""Все экраны WhaleUnion. Каждый экран: (id, заголовок, html, индекс активного пункта навигации или None)."""
from components import *

TRADES = [("ICP", "LONG", "10×", "2,33 → 2,90", "+242,98", "14 нояб, 16:54"),
          ("APT", "SHORT", "50×", "0,6032 → 0,5500", "+741,54", "7 нояб, 16:03"),
          ("AKE", "LONG", "20×", "0,006 → 0,006", "−7,99", "7 нояб, 15:53"),
          ("ETH", "LONG", "35×", "2 243,65 → 2 244,70", "−2,79", "7 нояб, 15:50"),
          ("DOT", "SHORT", "25×", "0,9243 → 0,8100", "+61,36", "6 нояб, 20:31"),
          ("DOGE", "LONG", "25×", "0,0723 → 0,0745", "+14,49", "6 нояб, 16:37"),
          ("BTC", "SHORT", "31×", "77 114,7 → 74 250,0", "+22,42", "5 нояб, 17:50"),
          ("BTC", "LONG", "15×", "80 534,1 → 80 900,0", "+1,59", "4 нояб, 18:40"),
          ("EVAA", "LONG", "10×", "1,60 → 1,62", "+1,15", "4 нояб, 18:21"),
          ("4STOCK", "LONG", "10×", "0,0029 → 0,0034", "+16,33", "3 нояб, 16:37")]

PAIRS = [("AAVE", "108,23", "+1,51%"), ("APT", "0,4546", "+1,11%"), ("NEAR", "3,123", "−0,35%"), ("ATOM", "1,297", "−0,84%"),
         ("ONDO", "0,3005", "−1,31%"), ("AVAX", "7,073", "−1,36%"), ("LTC", "44,090", "−1,51%"), ("ADA", "0,1507", "−1,56%"),
         ("ARB", "0,1321", "−1,90%"), ("OP", "0,07918", "−2,27%")]

def balance_big(int_part, dec, unit="USDT", size=38):
    return (f'<div class="h num row" style="align-items:baseline;gap:6px"><span style="font-size:{size}px;letter-spacing:-.03em">{int_part}</span>'
            f'<span class="mu" style="font-size:{int(size*0.63)}px">,{dec}</span><span class="mu t13" style="margin-left:4px">{unit}</span></div>')

# ---------------------------------------------------------------- 01 загрузка
def s_splash():
    h = ('<div class="screen no-nav" style="min-height:844px;justify-content:space-between;padding-top:24px">'
         '<div class="row"><div class="sk" style="width:40px;height:40px;border-radius:12px"></div><div class="grow col gap6">'
         '<div class="sk" style="width:120px;height:14px"></div><div class="sk" style="width:80px;height:10px"></div></div>'
         '<div class="sk" style="width:44px;height:44px;border-radius:50%"></div></div>'
         f'<div class="col" style="align-items:center;gap:18px;text-align:center">{logo(96, 56)}'
         '<div><div class="h" style="font-size:30px">WhaleUnion</div><div class="lbl t13" style="margin-top:6px;letter-spacing:.14em;text-transform:uppercase">Institutional exchange</div></div>'
         '<div class="bar" style="width:160px;height:4px"><i style="width:62%"></i></div>'
         '<div class="lbl">Подключаемся к рынку…</div></div>'
         '<div class="col gap10"><div class="sk" style="height:180px;border-radius:20px"></div>'
         '<div class="g2"><div class="sk" style="height:76px;border-radius:20px"></div><div class="sk" style="height:76px;border-radius:20px"></div></div>'
         '<div class="lbl" style="text-align:center;margin-top:8px">Единый депозит · Терминал · Торговый бот</div></div></div>')
    return ("splash", "Загрузка", h, None)

# ---------------------------------------------------------------- 02 главная
def s_home():
    h = '<div class="screen">'
    h += (f'<header class="row">{logo()}<div class="grow"><div class="h t18">WhaleUnion</div>'
          f'<div class="lbl t11" style="letter-spacing:.08em;text-transform:uppercase">Institutional exchange</div></div>'
          f'<a href="#notifications" class="ib" aria-label="Уведомления">{ic("bell", 20)}<span class="dot"></span></a>'
          f'<a href="#profile" class="avatar plain" aria-label="Профиль">IO</a></header>')
    h += ('<section class="card hl col gap12" aria-label="Баланс" style="border-radius:calc(var(--r) + 4px);padding:18px">'
          f'<div class="between"><span class="lbl t13">Общий баланс</span><button type="button" class="ib bare" aria-label="Скрыть баланс" style="width:32px;height:32px">{ic("eye", 18)}</button></div>'
          + balance_big("3 412", "46") +
          '<div class="row gap8"><span class="chip up num" style="font-size:12px">▲ +12,09 USDT · +0,35%</span><span class="lbl">за 24 ч</span></div>'
          f'<div style="margin:2px -4px 0">{spark(11, True, 340, 64, "ac", True, True)}</div>'
          + pills_fill(["24ч", "7д", "30д", "Всё"], 1) +
          '<div class="g4" style="gap:8px;margin-top:2px">'
          f'<a href="#deposit" class="act pri plain"><span>{ic("plus", 22, 2.2)}</span>Пополнить</a>'
          f'<a href="#withdraw" class="act plain"><span>{ic("up", 21)}</span>Вывести</a>'
          f'<a href="#spot" class="act plain"><span>{ic("swap", 21)}</span>Конверт.</a>'
          f'<a href="#history" class="act plain"><span>{ic("history", 21)}</span>История</a></div></section>')
    h += ('<a href="#terms" class="card col gap10 plain" aria-label="Условия начисления">'
          f'<div class="row gap10"><span class="tile-ic" style="width:36px;height:36px">{ic("shield", 19)}</span>'
          '<div class="grow"><div class="b t15">Начисление 2% в месяц</div><div class="lbl">До 5% осталось пополнить 1 588 $</div></div>'
          f'<span class="ac b t13">Подробнее</span></div><div class="bar"><i style="width:47%"></i></div>'
          '<div class="between num t11 mu b"><span>2 000 $ · 2%</span><span style="color:var(--tx)">3 412 $</span><span>5 000 $ · 5%</span></div></a>')
    h += ('<div class="g2"><div class="card tight"><div class="lbl">Нереализ. PnL</div><div class="num h t20" style="margin-top:6px">0,00 <span class="t12 mu">USDT</span></div></div>'
          '<div class="card tight"><div class="lbl">Реализ. PnL</div><div class="num h t20 up" style="margin-top:6px">+2 035,77 <span class="t12 mu">USDT</span></div></div></div>')
    h += '<div class="card g3 vdiv" style="padding:14px 4px;gap:0">'
    for v, l in [("0", "Открытые позиции"), ("0", "Сделок сегодня"), ("00:16", "Время сессии")]:
        h += f'<div style="padding:0 12px"><div class="num h t20">{v}</div><div class="lbl" style="margin-top:4px">{l}</div></div>'
    h += '</div>'
    h += ('<section class="card hl col gap12" aria-label="Торговый бот">'
          f'<div class="row"><span class="tile-ic" style="width:44px;height:44px">{ic("bot", 22)}</span>'
          '<div class="grow"><div class="b t16">Торговый бот</div><div class="lbl">Автосделки по вашему балансу</div></div>'
          '<span class="chip line">● ОСТАНОВЛЕН</span></div>'
          '<div class="g3 num" style="gap:8px">' + stat("Доступно", "3 412,46") + stat("Сессий", "7 · 2 в плюс") + stat("Итог", "+12,09", "up") + '</div>'
          f'<div class="row gap8"><a href="#bot" class="btn btn-pri grow">{ic("spark", 18, 2)}Авто-выбор сетапа</a>'
          '<a href="#bot" class="btn btn-sec plain" style="font-weight:700!important">Сетапы</a></div></section>')
    h += ('<section class="col gap10" aria-label="Рынок"><div class="sec-title"><span class="live">Рынок · вживую</span><a href="#pairs" class="t13">Все</a></div>'
          + seg(["Рост", "Падение", "Объём", "Мем"], 0, True) + '<div class="card flush divide">')
    for i, (c, p, ch) in enumerate([("AAVE", "108,23", "+1,51%"), ("APT", "0,4546", "+1,11%"), ("NEAR", "3,123", "−0,35%"), ("ATOM", "1,297", "−0,84%")]):
        u = ch.startswith("+"); k = "up" if u else "dn"
        h += (f'<a href="#futures" class="li plain">{coin(c)}<div class="grow"><div class="b t15">{c}/USDT</div><div class="lbl">Фьючерсы · до 50×</div></div>'
              f'{spark(20+i, u, 56, 24)}<div class="r num" style="width:80px"><div class="b">{p}</div><div class="t12 b {k}">{ch}</div></div></a>')
    h += '</div></section>'
    h += '<div class="g2">'
    for icn, ti, sub, href in [("gift", "Рефералы", "20 USDT за друга", "referrals"), ("chart", "Стратегии", "Инструкции и сетапы", "strategies"),
                               ("chat", "Поддержка", "Ответим в чате", "guide"), ("book", "Гид", "Как пользоваться", "guide")]:
        h += (f'<a href="#{href}" class="card col gap10 plain" style="padding:14px;min-height:104px"><span class="tile-ic neutral" style="width:36px;height:36px;color:var(--ac)">{ic(icn, 19)}</span>'
              f'<span><span class="b t15" style="display:block">{ti}</span><span class="lbl">{sub}</span></span></a>')
    h += '</div>'
    h += ('<section class="col gap10" aria-label="Последние сделки"><div class="sec-title"><h2>Последние сделки</h2><span class="lbl">21 сделка</span></div>'
          + seg(["Все", "Прибыль", "Убыток"], 0, True))
    for t in TRADES[:3]: h += trade_row(*t)
    h += '<a href="#history" class="btn btn-ghost plain" style="font-weight:700!important">Все сделки · 21</a></section></div>'
    return ("home", "Главная", h, 0)

# ---------------------------------------------------------------- 03 кошелёк
def s_wallet():
    h = '<div class="screen">' + topbar("Кошелёк USDT", None, f'<a href="#history" class="ib" aria-label="История">{ic("history", 20)}</a>')
    h += ('<section class="card hl col gap12" style="padding:18px"><div class="row gap10">' + coin("USDT", 40) +
          '<div class="grow"><div class="b">Tether USD</div><div class="lbl">Единый депозит для спота, фьючерсов и бота</div></div></div>'
          + balance_big("3 412", "46", "USDT", 36) +
          '<div class="g3 num" style="gap:8px">' + stat("Доступно", "3 412,46") + stat("В позициях", "0,00") + stat("В выводе", "0,00") + '</div>'
          '<div class="g2" style="gap:8px">'
          f'<a href="#deposit" class="btn btn-pri">{ic("plus", 18, 2.2)}Пополнить</a>'
          f'<a href="#withdraw" class="btn btn-sec plain" style="font-weight:800!important">{ic("up", 18)}Вывести</a></div></section>')
    h += ('<div class="card tight row gap10" style="background:var(--ac-soft);border-color:var(--ac-line)">'
          f'<span class="ac">{ic("info", 20)}</span><div class="grow t13">Пополните ещё <b>1 588 $</b>, чтобы начисление выросло до 5% в месяц.</div></div>')
    h += '<section class="col gap10"><div class="sec-title"><h2>Транзакции</h2><a href="#history" class="t13">Все</a></div>' + seg(["Все", "Пополнения", "Выводы", "Начисления"], 0, True)
    h += '<div class="card flush divide">'
    for icn, ti, sub, amt, k, st in [("down", "Пополнение", "TRC20 · 14 нояб, 12:10", "+1 000,00", "up", "Зачислено"),
                                     ("percent", "Начисление 2%", "Ежемесячно · 1 нояб", "+48,20", "up", "Зачислено"),
                                     ("up", "Вывод", "TON · 28 окт, 19:44", "−250,00", "", "Выполнен"),
                                     ("down", "Пополнение", "TRC20 · 20 окт, 09:31", "+2 000,00", "up", "Зачислено"),
                                     ("gift", "Реферальный бонус", "Ожидает квалификации", "+20,00", "mu", "В ожидании")]:
        h += (f'<div class="li"><span class="tile-ic neutral" style="color:var(--tx)">{ic(icn, 19)}</span><div class="grow"><div class="b">{ti}</div><div class="lbl">{sub}</div></div>'
              f'<div class="r num"><div class="xb {k}">{amt}</div><div class="lbl t11">{st}</div></div></div>')
    h += '</div></section></div>'
    return ("wallet", "Кошелёк USDT", h, 4)

# ---------------------------------------------------------------- 04 пополнение
def s_deposit():
    h = '<div class="screen no-nav">' + topbar("Пополнение", "wallet")
    h += '<div class="field"><span class="flabel">Монета</span><button type="button" class="input" style="width:100%;border-style:solid">' + coin("USDT", 28) + f'<span class="grow b t15" style="text-align:left">USDT · Tether</span>{ic("chevd", 18)}</button></div>'
    h += '<div class="field"><span class="flabel">Сеть</span>' + seg(["TRC20", "TON", "BEP20", "ERC20"], 0) + '</div>'
    h += ('<section class="card col gap12" style="align-items:center;text-align:center;padding:20px">'
          '<div style="width:200px;height:200px;border-radius:20px;background:#fff;padding:14px;display:flex">' +
          qr(9, 25, 172).replace('padding:7px', '') +
          '</div><div class="lbl">Адрес для пополнения · TRC20</div>'
          '<div class="b t15 num" style="word-break:break-all">TQn9 xR4e … demo … 7Hk2 Wp3a</div>'
          f'<div class="g2" style="width:100%;gap:8px"><button type="button" class="btn btn-pri" data-copy="TQn9xR4e-demo-7Hk2Wp3a">{ic("copy", 18)}Копировать</button>'
          f'<button type="button" class="btn btn-sec">{ic("share", 18)}Поделиться</button></div></section>')
    h += '<div class="card tight col gap8">'
    for l, v in [("Минимум", "10 USDT"), ("Зачисление", "~ 1 мин · 20 подтверждений"), ("Комиссия", "0 USDT")]:
        h += f'<div class="between t13"><span class="mu">{l}</span><span class="b">{v}</span></div>'
    h += '</div>'
    h += (f'<div class="card tight row gap10" style="background:var(--dn-soft);border-color:var(--dn);align-items:flex-start"><span class="dn">{ic("alert", 20)}</span>'
          '<div class="t13">Отправляйте только <b>USDT в сети TRC20</b>. Монеты в другой сети будут потеряны.</div></div>')
    h += '<button type="button" class="btn btn-sec btn-block">Я отправил — проверить зачисление</button></div>'
    return ("deposit", "Пополнение", h, None)

# ---------------------------------------------------------------- 05 вывод
def s_withdraw():
    h = '<div class="screen no-nav">' + topbar("Вывод USDT", "wallet")
    h += '<div class="field"><span class="flabel">Сеть</span>' + seg(["TRC20", "TON", "BEP20", "ERC20"], 0) + '</div>'
    h += (f'<div class="field"><label for="wd-addr">Адрес получателя</label><div class="input"><input id="wd-addr" placeholder="Вставьте адрес TRC20"><button type="button" class="max">Вставить</button></div></div>')
    h += ('<div class="field"><label for="wd-amt">Сумма</label><div class="input big"><input id="wd-amt" value="500,00" inputmode="decimal"><span class="unit">USDT</span><button type="button" class="max">MAX</button></div>'
          '<div class="lbl num" style="margin-top:6px">Доступно 3 412,46 USDT</div></div>')
    h += pills_fill(["25%", "50%", "75%", "100%"], -1)
    h += '<div class="card tight col gap8">'
    for l, v, k in [("Комиссия сети", "1,00 USDT", ""), ("Вы получите", "499,00 USDT", "xb"), ("Срок", "до 30 минут", ""), ("Лимит на сутки", "10 000 USDT", "")]:
        h += f'<div class="between t13 num"><span class="mu">{l}</span><span class="b {k}">{v}</span></div>'
    h += '</div>'
    h += (f'<div class="card tight row gap10" style="align-items:flex-start"><span class="mu">{ic("lock", 20)}</span>'
          '<div class="t13 mu">Вывод подтверждается в Telegram. Новые адреса доступны для вывода через 24 часа после добавления.</div></div>')
    h += '<button type="button" class="btn btn-pri lg btn-block">Вывести 500,00 USDT</button></div>'
    return ("withdraw", "Вывод", h, None)

# ---------------------------------------------------------------- 06 активы
def s_assets():
    h = '<div class="screen"><header class="between"><div><h1 class="page-title">Активы</h1><div class="lbl">Спот: кэш и монеты на балансе</div></div>'
    h += f'<a href="#history" class="ib" aria-label="История">{ic("history", 20)}</a></header>'
    h += ('<section class="card hl col gap12" style="padding:18px"><div class="between"><span class="lbl t13">Всего на споте</span>'
          f'<button type="button" class="ib bare" aria-label="Скрыть баланс" style="width:32px;height:32px">{ic("eye", 18)}</button></div>'
          + balance_big("3 412", "46", "USDT", 34) + '<div class="lbl">Кэш: <b style="color:var(--tx)">3 412,46 USDT</b> · Монеты: 0,00</div>'
          '<div class="g4" style="gap:8px">'
          f'<a href="#deposit" class="act pri plain"><span>{ic("plus", 22, 2.2)}</span>Пополнить</a>'
          f'<a href="#withdraw" class="act plain"><span>{ic("up", 21)}</span>Вывести</a>'
          f'<a href="#spot" class="act plain"><span>{ic("down", 21)}</span>Купить</a>'
          f'<a href="#spot" class="act plain"><span>{ic("swap", 21)}</span>Конверт.</a></div></section>')
    h += (f'<div class="row gap8"><div class="input grow" style="min-height:48px"><span class="mu">{ic("search", 18)}</span><input placeholder="BTC, ETH…" aria-label="Поиск монеты"></div>'
          f'<button type="button" class="ib" style="width:48px;height:48px" aria-label="Скрыть нулевые балансы">{ic("filter", 18)}</button></div>')
    h += ('<div class="card flush divide"><a href="#wallet" class="li plain">' + coin("USDT", 40) +
          f'<div class="grow"><div class="b t15">USDT</div><div class="lbl">Tether USD</div></div><div class="r num"><div class="b">3 412,46</div><div class="lbl">≈ 3 412,46 $</div></div><span class="mu">{ic("chev", 18)}</span></a>'
          '<div class="li" style="opacity:.6">' + coin("BTC", 40) + '<div class="grow"><div class="b t15">BTC</div><div class="lbl">Bitcoin</div></div><div class="r num"><div class="b">0,00000</div><div class="lbl">≈ 0,00 $</div></div><span style="width:18px"></span></div></div>')
    h += '<section class="col gap10"><div class="sec-title"><h2>История сделок</h2><span class="lbl">21 сделка</span></div>' + seg(["Все", "Прибыль", "Убыток"], 0, True)
    for t in TRADES[:4]: h += trade_row(*t)
    h += '<a href="#history" class="btn btn-ghost plain" style="font-weight:700!important">Посмотреть все сделки · 21</a></section>'
    h += (f'<div class="card tight row gap10" style="align-items:flex-start"><span class="ac">{ic("info", 20)}</span>'
          '<div class="t13 mu">Кэш — USDT с пополнения. Купленные монеты лежат на споте и не идут в фьючерсную маржу, пока вы сами не сконвертируете их обратно в USDT.</div></div></div>')
    return ("assets", "Активы", h, 1)

# ---------------------------------------------------------------- 07 фьючерсы
def ticker_head(spot=False):
    chips = '<span class="chip">SPOT</span>' if spot else '<span class="chip">PERP</span><span class="chip ac">до 100×</span>'
    return (f'<div class="row">{coin("BTC", 40)}<div class="grow">'
            f'<a href="#pairs" class="h t18 row gap6 plain" style="font-weight:800!important">BTC/USDT <span class="mu">{ic("chevd", 16)}</span></a>'
            f'<div class="row gap6" style="margin-top:3px">{chips}</div></div>'
            '<div class="num" style="text-align:right"><div class="h t22 dn">64 045,6</div><div class="t13 b dn">−1,05%</div></div>'
            f'<button type="button" class="ib bare" aria-label="В избранное" style="margin-right:-10px">{ic("star", 20)}</button></div>')

def chart_card(spot=False):
    h = '<section class="card col gap10" aria-label="График" style="padding:12px 12px 10px"><div class="row" style="gap:4px">'
    for i, tf in enumerate(["1м", "5м", "15м", "1ч", "4ч", "1Д"]):
        on = i == 2
        h += f'<button type="button" class="b t12" style="border:0;border-radius:8px;padding:6px 9px;background:{"var(--s2)" if on else "transparent"};color:{"var(--tx)" if on else "var(--mu)"}">{tf}</button>'
    h += f'<span class="grow"></span><button type="button" class="ib" style="width:36px;height:36px;border-radius:10px;background:var(--s2)" aria-label="Во весь экран">{ic("expand", 16)}</button></div><div class="row gap6" style="flex-wrap:wrap">'
    for ind, on in [("MA7", True), ("MA25", False), ("EMA", False), ("BOLL", False), ("VWAP", False), ("MACD", False), ("RSI", False)]:
        h += f'<span class="chip{" ac" if on else ""}" style="font-size:10.5px">{ind}</span>'
    h += '</div><div>' + (candles(entry=None, tp=None) if spot else candles()) + '</div>'
    h += '<div class="num between t11 mu" style="padding-right:52px"><span>08:00</span><span>11:00</span><span>14:00</span></div></section>'
    return h

def s_futures():
    h = '<div class="screen">' + f'<div class="row gap10"><div class="grow">{seg(["Фьючерсы", "Спот"], 0)}</div><a href="#deposit" class="ib" aria-label="Пополнить">{ic("plus", 20)}</a></div>'
    h += ticker_head()
    h += '<div class="card tight g3 num" style="gap:10px 8px">'
    for l, v, k in [("24ч макс.", "65 210,0", ""), ("24ч мин.", "63 702,4", ""), ("Объём 24ч", "4,16M BTC", ""),
                    ("Маркировка", "64 047,1", ""), ("Индекс", "64 051,8", ""), ("Фандинг 03:12:44", "+0,0100%", "ac")]:
        h += stat(l, v, k)
    h += '</div>' + chart_card()
    h += '<section class="card hl col gap12" aria-label="Новый ордер">'
    h += (f'<div class="row gap8"><button type="button" class="btn btn-sec sm grow" style="border-radius:var(--rs);min-height:44px">Изолированная <span class="mu">{ic("chevd", 14)}</span></button>'
          '<button type="button" class="btn sm" style="width:96px;min-height:44px;border-radius:var(--rs);background:var(--ac-soft);color:var(--ac);border:1px solid var(--ac-line);font-size:15px">20×</button></div>')
    h += seg(["Рыночный", "Лимитный", "Стоп"], 0, True)
    h += ('<div><div class="between" style="align-items:baseline"><label for="lev" class="lbl t13">Кредитное плечо</label><span class="num h t16">20×</span></div>'
          '<input id="lev" class="range" type="range" min="1" max="100" value="20" style="--p:19%">'
          '<div class="num between t11 mu b"><span>1×</span><span>25×</span><span>50×</span><span>75×</span><span>100×</span></div></div>')
    h += ('<div class="field"><label for="amt">Маржа, USDT</label><div class="input big"><input id="amt" value="25,00" inputmode="decimal"><span class="unit">USDT</span></div>'
          '<div class="lbl num" style="margin-top:6px">Объём позиции ≈ 500 USDT · 0,0078 BTC · доступно 3 412,46</div></div>')
    h += '<div class="g4" style="gap:6px">' + "".join(f'<button type="button" class="btn btn-sec sm" style="border-radius:var(--rs);background:transparent">{p}</button>' for p in ["10%", "25%", "50%", "100%"]) + '</div>'
    h += '<div class="between"><span class="b">Тейк-профит / Стоп-лосс</span><button type="button" class="toggle on" role="switch" aria-checked="true" aria-label="TP/SL"></button></div>'
    h += '<div class="g2" style="gap:8px"><div class="inset"><div class="lbl t11 up">TP · цена</div><div class="num xb t16" style="margin-top:2px">63 800,0</div></div><div class="inset"><div class="lbl t11 dn">SL · цена</div><div class="num xb t16" style="margin-top:2px">64 900,0</div></div></div>'
    h += '<div class="col gap6 t13 num">'
    for l, v, k in [("Ликвидация, если шорт", "≈ 67 280,4", "dn"), ("Ликвидация, если лонг", "≈ 61 012,3", "dn"), ("Комиссия", "0,20 USDT", "")]:
        h += f'<div class="between"><span class="mu">{l}</span><span class="b {k}">{v}</span></div>'
    h += ('</div><div class="g2"><button type="button" class="btn btn-long"><span class="t16">Лонг</span><small class="num">▲ 64 045,7</small></button>'
          '<button type="button" class="btn btn-short"><span class="t16">Шорт</span><small class="num">▼ 64 045,6</small></button></div></section>')
    h += '<section class="card col gap8" aria-label="Стакан">' + seg(["Стакан", "Сделки"], 0, True)
    h += ('<div class="split" style="margin-top:4px"><div style="width:33%;background:var(--up)"></div><div class="grow" style="background:var(--dn)"></div></div>'
          '<div class="num between t11 b"><span class="up">Покупки 33%</span><span class="dn">Продажи 67%</span></div>'
          '<div class="between t11 mu b"><span>Цена, USDT</span><span>Кол-во, BTC</span></div>')
    for p, q, w in [(64051.2, "0,842", 62), (64049.8, "1,204", 88), (64048.1, "0,318", 26), (64047.0, "0,611", 45), (64045.9, "0,094", 12)]:
        h += f'<div class="ob ask num"><i style="width:{w}%"></i><span>{fmt(p)}</span><span>{q}</span></div>'
    h += '<div class="between" style="padding:8px 6px;border-top:1px solid var(--bd);border-bottom:1px solid var(--bd)"><span class="h num t20 dn">64 045,6 ▼</span><span class="lbl num">Спред 0,1 · 0,0002%</span></div>'
    for p, q, w in [(64045.6, "0,211", 18), (64044.3, "0,457", 34), (64043.0, "0,972", 70), (64041.7, "0,126", 11), (64040.2, "0,388", 30)]:
        h += f'<div class="ob bid num"><i style="width:{w}%"></i><span>{fmt(p)}</span><span>{q}</span></div>'
    h += '</section>'
    h += '<section class="col gap10" aria-label="Позиции">' + seg(["Позиции 1", "Ордера 0", "История"], 0, True)
    h += (f'<div class="card hl col gap12"><div class="row gap10">{coin("BTC", 34)}<div class="grow row gap6"><span class="xb">BTCUSDT</span><span class="chip dn">SHORT 20×</span><span class="chip">Изолир.</span></div>'
          f'<a href="#share" class="ib bare" aria-label="Поделиться PnL" style="margin-right:-8px">{ic("share", 18)}</a></div>'
          '<div class="between" style="align-items:flex-end"><div><div class="lbl">Нереализ. PnL</div><div class="h num t28 up" style="letter-spacing:-.02em">+5,68 <span class="t13 mu">USDT</span></div></div>'
          '<span class="chip up num" style="font-size:13px;padding:5px 9px">ROE +11,31%</span></div><div class="g3 num" style="gap:10px 8px">')
    for l, v, k in [("Размер", "0,0156 BTC", ""), ("Вход", "64 410,0", ""), ("Маркировка", "64 045,6", ""), ("Маржа", "50,24 USDT", ""), ("Ликвидация", "67 280,4", "dn"), ("TP / SL", "63 800 / —", "")]:
        h += stat(l, v, k)
    h += ('</div><div class="g3" style="gap:8px"><button type="button" class="btn btn-sec sm" style="border-radius:var(--rs);min-height:44px">TP / SL</button>'
          '<button type="button" class="btn btn-sec sm" style="border-radius:var(--rs);min-height:44px">Закрыть 50%</button>'
          '<button type="button" class="btn btn-out-dn sm" style="border-radius:var(--rs);min-height:44px">Закрыть</button></div></div></section></div>')
    return ("futures", "Торговля · Фьючерсы", h, 2)

# ---------------------------------------------------------------- 08 спот
def s_spot():
    h = '<div class="screen">' + f'<div class="row gap10"><div class="grow">{seg(["Фьючерсы", "Спот"], 1)}</div><a href="#deposit" class="ib" aria-label="Пополнить">{ic("plus", 20)}</a></div>'
    h += ticker_head(True) + chart_card(True)
    h += '<section class="card hl col gap12" aria-label="Спотовый ордер">'
    h += ('<div class="g2" style="gap:6px;padding:4px;background:var(--s2);border-radius:calc(var(--rs) + 4px)">'
          '<button type="button" class="btn sm" style="background:var(--up);color:var(--on-up);border-radius:var(--rs)">Купить</button>'
          '<button type="button" class="btn sm" style="background:transparent;color:var(--mu);border-radius:var(--rs)">Продать</button></div>')
    h += seg(["Рыночный", "Лимитный"], 0, True)
    h += ('<div class="field"><div class="between" style="margin-bottom:6px"><label for="sq" class="lbl t13">Количество</label>'
          '<div class="pills"><button type="button" class="pill on" style="padding:4px 10px">в BTC</button><button type="button" class="pill" style="padding:4px 10px">в USDT</button></div></div>'
          '<div class="input big"><input id="sq" placeholder="0" inputmode="decimal"><span class="unit">BTC</span></div>'
          '<div class="lbl num" style="margin-top:6px">Доступно: 3 412,46 USDT</div></div>')
    h += '<div class="g4" style="gap:6px">' + "".join(f'<button type="button" class="btn btn-sec sm" style="border-radius:var(--rs);background:transparent">{p}</button>' for p in ["25%", "50%", "75%", "100%"]) + '</div>'
    h += '<div class="inset col gap8 t13 num">'
    for l, v in [("Цена", "64 105,5 USDT"), ("Количество", "—"), ("Сумма к оплате ≈", "—"), ("Комиссия", "0,1%")]:
        h += f'<div class="between"><span class="mu">{l}</span><span class="b">{v}</span></div>'
    h += '</div><button type="button" class="btn btn-long lg" style="flex-direction:row"><span class="t16">Купить BTC</span></button>'
    h += '<div class="lbl" style="text-align:center">Ордер исполняется по текущей цене рынка</div></section>'
    h += '<section class="col gap10"><div class="sec-title"><h2>Открытые ордера</h2><span class="lbl">0</span></div>'
    h += f'<div class="card col gap8" style="align-items:center;text-align:center;padding:24px"><span class="tile-ic neutral" style="color:var(--mu)">{ic("layers", 20)}</span><div class="b">Ордеров нет</div><div class="lbl">Лимитные ордера появятся здесь</div></div></section></div>'
    return ("spot", "Торговля · Спот", h, 2)

# ---------------------------------------------------------------- 09 выбор пары
def s_pairs():
    h = '<div class="sheet-dim" aria-hidden="true"></div><div class="sheet"><div class="grabber" aria-hidden="true"></div><div class="screen no-nav" style="padding-top:10px">'
    h += f'<div class="between"><h1 class="h t22">Фьючерсы · USDT</h1><a href="#futures" class="ib" aria-label="Закрыть">{ic("close", 18)}</a></div>'
    h += f'<div class="input" style="min-height:48px"><span class="mu">{ic("search", 18)}</span><input placeholder="Поиск: BTC, PEPE…" aria-label="Поиск пары"></div>'
    h += seg(["★", "Основные", "Мем", "Новые"], 1, True)
    h += '<div class="between t11 mu b" style="padding:0 2px"><span>Пара · объём</span><span>Цена · 24ч</span></div><div class="card flush divide">'
    for i, (c, p, ch) in enumerate(PAIRS):
        k = "up" if ch.startswith("+") else "dn"
        star = "ac" if i < 2 else "mu"
        h += (f'<a href="#futures" class="li plain"><span class="{star}" aria-hidden="true">{ic("star", 16)}</span>{coin(c, 34)}'
              f'<div class="grow"><div class="b t15">{c}<span class="mu">/USDT</span></div><div class="lbl">до 50× · {["128M","94M","61M","44M","38M","120M","83M","71M","66M","52M"][i]}</div></div>'
              f'<div class="r num"><div class="b">{p}</div><span class="chip {k}" style="margin-top:3px">{ch}</span></div></a>')
    h += '</div></div></div>'
    return ("pairs", "Выбор пары", h, None)

# ---------------------------------------------------------------- 10 торговый бот
def s_bot():
    h = '<div class="screen">' + topbar("Торговый бот", "home", f'<button type="button" class="ib" aria-label="Обновить">{ic("refresh", 18)}</button>')
    h += ('<section class="card hl col gap12"><div class="row">'
          f'<span class="tile-ic" style="width:48px;height:48px">{ic("bot", 24)}</span><div class="grow"><div class="lbl">Статус</div><div class="b t16">Остановлен</div></div>'
          '<div style="text-align:right"><div class="lbl">Доступно</div><div class="num xb t16 ac">3 412,46 USDT</div></div></div>'
          f'<div class="inset row gap8 t12" style="background:rgba(245,184,61,.10);border-color:rgba(245,184,61,.35)"><span style="color:var(--gold)">{ic("clock", 18)}</span>Дождитесь завершения или запустите новый сетап после таймера.</div>'
          f'<button type="button" class="btn btn-pri lg btn-block">{ic("spark", 18, 2)}Авто-выбор лучшего сетапа</button></section>')
    h += '<section class="col gap10"><div class="sec-title"><h2>Сетапы</h2>' + '<span class="lbl">обновлено сейчас</span></div>' + seg(["Все", "Фундамент", "Мем"], 0, True)
    for c, kind, lev, t, m, entry, ch, best in [("LINK", "фундамент", "20×", "49 мин", "160,80", "9,071", "−1,41%", True),
                                                 ("GRT", "фундамент", "20×", "54 мин", "129,47", "0,01657", "−0,42%", False),
                                                 ("GOAT", "мем", "5×", "37 мин", "146,46", "0,01061", "−2,21%", False)]:
        cls = "card hl" if best else "card"
        bb = '<span class="chip gold">★ лучший</span>' if best else ""
        h += (f'<div class="{cls} col gap10"><div class="row gap10">{coin(c, 38)}<div class="grow"><div class="row gap6"><span class="xb t15">{c}/USDT</span><span class="chip up">LONG</span>{bb}</div>'
              f'<div class="lbl" style="margin-top:2px">{kind} · {lev} · {t}</div></div><div style="text-align:right" class="num"><div class="xb t15">{m}</div><div class="lbl t11">USDT маржа</div></div></div>'
              f'<div class="g3 num" style="gap:8px">' + stat("Вход около", entry) + stat("24ч", ch, "dn") + stat("Профит до", "15% маржи", "up") + '</div>'
              f'<div class="row gap8"><span class="check">{ic("check", 14, 2.4)}TP/SL внутри</span><span class="grow"></span>'
              f'<button type="button" class="btn {"btn-pri" if best else "btn-sec"} sm">Запустить</button></div></div>')
    h += '</section>'
    h += ('<section class="card col gap12"><div class="between"><h2 class="h t18">История и статистика</h2><span class="mu">' + ic("chevd", 18) + '</span></div>'
          '<div class="g2 num" style="gap:10px">' + stat("Сессий", "7") + stat("Успешных", "2", "up") + stat("Сделок в текущей", "0") + stat("Итог текущей", "0,00 USDT") + '</div>'
          '<div class="inset between"><span class="lbl t13">Сумма по истории</span><span class="xb num up">+12,09 USDT</span></div>')
    for c, side, lev, pnl, dt in [("APT", "LONG", "5×", "−0,42", "27.10.2026, 18:27"), ("DOGS", "SHORT", "10×", "+1,68", "27.10.2026, 14:01")]:
        k = "up" if side == "LONG" else "dn"; pk = "dn" if pnl.startswith("−") else "up"
        h += (f'<div class="row gap10">{coin(c, 32)}<div class="grow"><div class="row gap6"><span class="b">{c}USDT</span><span class="chip {k}">{side} {lev}</span></div><div class="lbl t11">{dt}</div></div>'
              f'<span class="xb num {pk}">{pnl} USDT</span></div>')
    h += '</section></div>'
    return ("bot", "Торговый бот", h, 0)

# ---------------------------------------------------------------- 11 стратегии
STRATS = [
  ("chart", "Торговля по тренду", "Когда использовать: у рынка есть явное направление.",
   ["Если цена выше средней — ищешь только лонг, если ниже — только шорт.", "Не входи на самом пике. Жди отката к зоне средней или к прошлому уровню.",
    "Вход после того, как свеча снова пошла в сторону тренда.", "Стоп ставь за последний локальный минимум для лонга или максимум для шорта.",
    "Тейк — следующий уровень или 2 размера стопа. Если тренд сломался, выходи."], "Поздний вход и резкий разворот. Плечо 2–5×."),
  ("target", "Пробой уровня", "Когда использовать: цена долго ходит в диапазоне и потом выходит из него.",
   ["Отметь уровень, который цена уже несколько раз не смогла пройти.", "Жди закрытия свечи за уровнем, а не просто касания.",
    "Безопаснее входить на возврате к пробитому уровню, а не в первом импульсе.", "Стоп — обратно внутрь диапазона. Если цена вернулась, сетап отменён.",
    "Цель — высота прошлого диапазона, отложенная от точки пробоя."], "Ложный пробой. Не усредняйся против возврата в диапазон."),
  ("pulse", "Возврат к средней", "Когда использовать: рынок боковой, без сильного тренда.",
   ["Найди середину диапазона: где цена чаще всего возвращается.", "Если цена сильно ушла вверх от середины — ищи шорт. Сильно вниз — лонг.",
    "Подтверждение: длинная тень, замедление, отказ идти дальше.", "Тейк — середина диапазона, не дальний край."], "Начало нового тренда. Держи короткий стоп."),
]
def s_strategies():
    h = '<div class="screen">' + topbar("Стратегии", "home")
    h += '<div class="lbl t13" style="margin-top:-6px">Короткие инструкции: когда входить, где стоп и где тейк.</div>'
    h += pills(["Все", "Тренд", "Диапазон", "Для новичков"], 0)
    for i, (icn, title, when, steps, risk) in enumerate(STRATS):
        h += (f'<article class="card col gap12"><div class="row gap10"><span class="tile-ic">{ic(icn, 20)}</span><div class="grow"><h2 class="h t18">{title}</h2>'
              f'<div class="lbl">{when}</div></div></div><ol class="col gap10" style="margin:0;padding:0;list-style:none">')
        for n, st in enumerate(steps, 1):
            h += f'<li class="row gap10" style="align-items:flex-start"><span class="num xb t12 ac" style="width:22px;height:22px;flex:none;border-radius:7px;background:var(--ac-soft);display:flex;align-items:center;justify-content:center">{n}</span><span class="t13" style="line-height:1.5">{st}</span></li>'
        h += (f'</ol><div class="inset row gap8 t12" style="background:rgba(245,184,61,.10);border-color:rgba(245,184,61,.35);align-items:flex-start">'
              f'<span style="color:var(--gold)">{ic("alert", 16)}</span><span><b style="color:var(--gold)">Риск:</b> {risk}</span></div>'
              f'<a href="#futures" class="btn btn-sec sm plain" style="font-weight:800!important">Открыть терминал</a></article>')
    h += '</div>'
    return ("strategies", "Стратегии", h, 0)

# ---------------------------------------------------------------- 12 история сделок
def s_history():
    h = '<div class="screen">' + topbar("История сделок", "assets", f'<button type="button" class="ib" aria-label="Фильтр">{ic("filter", 18)}</button>')
    h += ('<div class="card g3 vdiv num" style="padding:14px 4px;gap:0">'
          '<div style="padding:0 12px"><div class="lbl">Сделок</div><div class="h t18">21</div></div>'
          '<div style="padding:0 12px"><div class="lbl">Винрейт</div><div class="h t18">71%</div></div>'
          '<div style="padding:0 12px"><div class="lbl">Итог, USDT</div><div class="h t18 up">+2 035,77</div></div></div>')
    h += seg(["Все", "Прибыль", "Убыток"], 0, True) + pills(["Ноябрь", "Октябрь", "Фьючерсы", "Спот", "Бот"], 0)
    h += '<div class="lbl b" style="letter-spacing:.06em;text-transform:uppercase;margin-top:2px">Ноябрь</div>'
    for t in TRADES: h += trade_row(*t)
    h += '<button type="button" class="btn btn-ghost">Загрузить ещё</button></div>'
    return ("history", "История сделок", h, 1)

# ---------------------------------------------------------------- 13 шеринг PnL
def s_share():
    h = '<div class="screen no-nav">' + topbar("Поделиться сделкой", "history")
    h += (f'<div class="share col gap16" style="gap:18px"><div class="between"><div class="row gap8">{logo(32, 20)}<span class="h t15">WhaleUnion</span></div><span class="lbl t11">7 нояб 2026, 16:03</span></div>'
          f'<div class="row gap10">{coin("APT", 40)}<div><div class="xb t18">APTUSDT</div><div class="row gap6" style="margin-top:3px"><span class="chip dn">SHORT 50×</span><span class="chip">Фьючерсы</span></div></div></div>'
          '<div><div class="lbl">ROE</div><div class="h num up" style="font-size:56px;letter-spacing:-.04em;line-height:1.05">+441,0%</div><div class="num xb t20 up" style="margin-top:4px">+741,54 USDT</div></div>'
          '<div class="g2 num" style="gap:10px">' + stat("Цена входа", "0,6032") + stat("Цена выхода", "0,5500") + '</div>'
          '<div class="inset row gap12" style="background:var(--bg)">' + qr(3, 21, 76) + '<div class="grow"><div class="b t15">Торгуй в Telegram</div><div class="lbl" style="margin-top:2px">t.me/WhaleUniobot</div>'
          '<div class="chip ac" style="margin-top:8px">+20 USDT по моей ссылке</div></div></div></div>')
    h += pills_fill(["Показывать сумму", "Только %"], 0)
    h += (f'<button type="button" class="btn btn-pri lg btn-block">{ic("send", 18)}Отправить в чат</button>'
          f'<div class="g2" style="gap:8px"><button type="button" class="btn btn-sec">{ic("story", 18)}В историю</button><button type="button" class="btn btn-sec">{ic("download", 18)}Сохранить</button></div></div>')
    return ("share", "Поделиться PnL", h, None)

# ---------------------------------------------------------------- 14 рефералы
def s_referrals():
    h = '<div class="screen"><header><h1 class="page-title">Рефералы</h1><div class="lbl t13">20 USDT за каждого квалифицированного друга</div></header>'
    h += ('<section class="card hl col gap12"><div class="lbl t13">Твоя ссылка</div>'
          '<div class="inset b t13 ellipsis num">https://t.me/WhaleUniobot?start=ref_JUYPYIDW</div>'
          f'<div class="g2" style="gap:8px"><button type="button" class="btn btn-pri">{ic("send", 18)}Пригласить</button><button type="button" class="btn btn-sec" data-copy="https://t.me/WhaleUniobot?start=ref_JUYPYIDW">{ic("copy", 18)}Копировать</button></div></section>')
    h += '<div class="g2">'
    for l, v, k in [("Приглашено", "1", ""), ("Квалифицировано", "0", ""), ("Начислено", "0 USDT", ""), ("Доступно", "0 USDT", "ac")]:
        h += f'<div class="card tight"><div class="lbl">{l}</div><div class="h t22 num {k}" style="margin-top:4px">{v}</div></div>'
    h += '</div>'
    h += ('<div class="card col gap10"><div class="between"><span class="b">Прогресс до 500 USDT</span><span class="num b mu">0%</span></div>'
          '<div class="bar"><i style="width:2%"></i></div><div class="lbl">Осталось 500 USDT до лимита</div>'
          '<div class="between num t11 mu b"><span>0</span><span>5 друзей · 100</span><span>25 друзей · 500</span></div></div>')
    h += '<section class="card col gap12"><h2 class="h t18">Как это работает</h2>'
    for n, st in enumerate(["Скопируй ссылку и отправь другу.", "Друг открывает бота по ссылке и запускает мини-апп.",
                            "Друг пополняет баланс реальным депозитом USDT.", "Ты получаешь 20 USDT, когда друг становится квалифицированным."], 1):
        h += f'<div class="row gap10" style="align-items:flex-start"><span class="num xb t12 ac" style="width:22px;height:22px;flex:none;border-radius:7px;background:var(--ac-soft);display:flex;align-items:center;justify-content:center">{n}</span><span class="t13" style="line-height:1.5">{st}</span></div>'
    h += '</section><section class="col gap10"><div class="sec-title"><h2>Твои друзья</h2><span class="lbl">1</span></div>'
    h += ('<div class="card tight row"><div class="avatar" style="width:38px;height:38px;font-size:13px">АК</div><div class="grow"><div class="b">@alex_k</div><div class="lbl">Присоединился 12 нояб</div></div>'
          '<span class="chip">Ждёт депозита</span></div></section></div>')
    return ("referrals", "Рефералы", h, 3)

# ---------------------------------------------------------------- 15 условия начисления
def s_terms():
    h = '<div class="screen no-nav">' + topbar("Условия начисления", "home")
    h += ('<section class="card hl col gap12"><div class="lbl t13">Ваш уровень</div><div class="row" style="align-items:baseline;gap:8px"><span class="h ac" style="font-size:40px">2%</span><span class="b mu">в месяц</span></div>'
          '<div class="bar"><i style="width:47%"></i></div><div class="between num t12"><span class="mu">Баланс 3 412 $</span><span class="b">до 5% — ещё 1 588 $</span></div>'
          f'<a href="#deposit" class="btn btn-pri btn-block">{ic("plus", 18, 2.2)}Пополнить на 1 588 $</a></section>')
    h += '<section class="card flush divide">'
    for lvl, cond, pct, on in [("Старт", "до 2 000 $", "—", False), ("Уровень 1", "от 2 000 $", "2% / мес", True), ("Уровень 2", "от 5 000 $", "5% / мес", False)]:
        mark = '<span class="chip ac">Вы здесь</span>' if on else ""
        h += f'<div class="li"><div class="grow"><div class="row gap6"><span class="b t15">{lvl}</span>{mark}</div><div class="lbl">{cond}</div></div><span class="h t18 num {"ac" if on else ""}">{pct}</span></div>'
    h += '</section><section class="card col gap10"><h2 class="h t18">Как начисляется</h2>'
    for icn, t in [("clock", "Начисление раз в месяц на баланс кошелька USDT."), ("percent", "Процент считается от среднего баланса за месяц."),
                   ("info", "[Уточните условия: минимальный срок, влияние открытых позиций и вывода]")]:
        h += f'<div class="row gap10" style="align-items:flex-start"><span class="ac">{ic(icn, 18)}</span><span class="t13" style="line-height:1.5">{t}</span></div>'
    h += '</section></div>'
    return ("terms", "Условия начисления", h, None)

# ---------------------------------------------------------------- 16 уведомления
def s_notifications():
    h = '<div class="screen no-nav">' + topbar("Уведомления", "home", '<button type="button" class="btn btn-sec sm" style="min-height:40px">Прочитать все</button>')
    h += seg(["Все", "Сделки", "Кошелёк", "Алерты"], 0, True)
    h += '<div class="lbl b" style="letter-spacing:.06em;text-transform:uppercase">Сегодня</div>'
    items = [("check", "up", "Позиция закрыта по TP", "BTCUSDT SHORT 20× · +5,68 USDT", "14:32", True),
             ("bell", "ac", "Ценовой алерт", "ETH пересёк 2 300,00 вверх", "12:18", True),
             ("down", "up", "Пополнение зачислено", "+1 000,00 USDT · TRC20", "12:10", False)]
    items2 = [("bot", "ac", "Бот завершил сессию", "Итог сессии +1,68 USDT", "Вчера", False),
              ("gift", "gold", "Друг присоединился", "@alex_k открыл бота по вашей ссылке", "12 нояб", False),
              ("alert", "dn", "Близко к ликвидации", "APTUSDT · маржа 18% — пополните или закройте", "7 нояб", False)]
    def item(icn, k, ti, sub, t, new):
        col = "var(--gold)" if k == "gold" else f"var(--{k})"
        bg = "rgba(245,184,61,.14)" if k == "gold" else f"var(--{k}-soft)"
        dot = '<span style="width:8px;height:8px;border-radius:50%;background:var(--ac);flex:none"></span>' if new else ""
        return (f'<div class="card tight row" style="align-items:flex-start"><span class="tile-ic" style="background:{bg};color:{col}">{ic(icn, 19)}</span>'
                f'<div class="grow"><div class="between"><span class="b">{ti}</span><span class="lbl t11">{t}</span></div><div class="lbl t13" style="margin-top:2px">{sub}</div></div>{dot}</div>')
    for it in items: h += item(*it)
    h += '<div class="lbl b" style="letter-spacing:.06em;text-transform:uppercase;margin-top:4px">Ранее</div>'
    for it in items2: h += item(*it)
    h += f'<button type="button" class="btn btn-sec btn-block">{ic("plus", 18)}Создать ценовой алерт</button></div>'
    return ("notifications", "Уведомления", h, None)

# ---------------------------------------------------------------- 17 профиль
def s_profile(theme):
    h = '<div class="screen no-nav">' + topbar("Профиль", "home")
    h += ('<section class="card hl row"><div class="avatar" style="width:56px;height:56px;font-size:18px">IO</div><div class="grow"><div class="h t18">Ihor O.</div><div class="lbl">@ihor_o · ID 7 418 220</div></div>'
          '<span class="chip ac">Уровень 1</span></section>')
    h += '<div class="g3">'
    for l, v in [("Сделок", "21"), ("Винрейт", "71%"), ("С нами", "34 дня")]:
        h += f'<div class="card tight"><div class="lbl">{l}</div><div class="h t18 num" style="margin-top:4px">{v}</div></div>'
    h += '</div><section class="col gap8"><div class="lbl b" style="letter-spacing:.06em;text-transform:uppercase">Оформление</div>'
    h += '<div class="theme-pick" role="radiogroup" aria-label="Тема оформления">'
    for key, name, bg, s1, ac, tx in [("ocean", "Синяя", "#060A12", "#0E1522", "#4C8DFF", "#EEF3FA"), ("mono", "Чёрная", "#000000", "#141416", "#FFFFFF", "#FFFFFF")]:
        on = key == theme
        h += (f'<button type="button" role="radio" aria-checked="{"true" if on else "false"}" data-theme-option="{key}" class="{"on" if on else ""}">'
              f'<span class="pv" style="background:{bg};border:1px solid {s1}"><i style="width:60%;height:8px;background:{tx};opacity:.85"></i>'
              f'<i style="height:30px;background:{s1}"></i><i style="width:70%;height:18px;margin-top:auto;background:{ac};border-radius:{"99px" if key == "mono" else "6px"}"></i></span>'
              f'<span class="name">{name}<span class="radio"></span></span></button>')
    h += '</div></section>'
    h += '<section class="col gap8"><div class="lbl b" style="letter-spacing:.06em;text-transform:uppercase">Настройки</div><div class="card flush divide">'
    for icn, t, right in [("globe", "Язык", '<span class="lbl t13">Русский</span>'), ("bell", "Уведомления о сделках", '<button type="button" class="toggle on" role="switch" aria-checked="true" aria-label="Уведомления о сделках"></button>'),
                          ("vibrate", "Вибрация при нажатии", '<button type="button" class="toggle on" role="switch" aria-checked="true" aria-label="Вибрация"></button>'),
                          ("eye", "Скрывать баланс при входе", '<button type="button" class="toggle" role="switch" aria-checked="false" aria-label="Скрывать баланс"></button>'),
                          ("shield", "Безопасность вывода", f'<span class="mu">{ic("chev", 18)}</span>')]:
        h += f'<div class="li" style="padding:12px 0"><span class="tile-ic neutral" style="color:var(--tx);width:36px;height:36px">{ic(icn, 18)}</span><span class="grow b">{t}</span>{right}</div>'
    h += '</div></section><section class="col gap8"><div class="lbl b" style="letter-spacing:.06em;text-transform:uppercase">Помощь</div><div class="card flush divide">'
    for icn, t, href in [("book", "Гид и вопросы", "guide"), ("chat", "Поддержка", "guide"), ("shield", "Условия начисления", "terms"), ("lock", "Документы и конфиденциальность", "legal")]:
        h += f'<a href="#{href}" class="navrow"><span class="tile-ic neutral" style="color:var(--tx);width:36px;height:36px">{ic(icn, 18)}</span><span class="grow">{t}</span><span class="chev">{ic("chev", 18)}</span></a>'
    h += '</div></section><div class="lbl" style="text-align:center">WhaleUnion · версия 2.0</div></div>'
    return ("profile", "Профиль", h, None)

# ---------------------------------------------------------------- 18 гид и поддержка
def s_guide():
    h = '<div class="screen no-nav">' + topbar("Гид и поддержка", "home")
    h += (f'<section class="card hl col gap12"><div class="row"><span class="tile-ic" style="width:48px;height:48px">{ic("chat", 22)}</span>'
          '<div class="grow"><div class="b t16">Поддержка 24/7</div><div class="lbl">Отвечаем в чате в среднем за 5 минут</div></div></div>'
          f'<button type="button" class="btn btn-pri btn-block">{ic("send", 18)}Написать в поддержку</button></section>')
    h += '<div class="g2">'
    for icn, t, s, href in [("wallet", "Пополнение", "Сети и сроки", "deposit"), ("trade", "Фьючерсы", "Плечо и маржа", "futures"),
                            ("bot", "Торговый бот", "Сетапы и сессии", "bot"), ("chart", "Стратегии", "Пошагово", "strategies")]:
        h += f'<a href="#{href}" class="card col gap8 plain" style="padding:14px"><span class="ac">{ic(icn, 20)}</span><span class="b">{t}</span><span class="lbl" style="margin-top:-4px">{s}</span></a>'
    h += '</div><section class="card faq" style="padding:4px 16px"><h2 class="h t18" style="padding:14px 0 4px">Частые вопросы</h2><div>'
    qa = [("Как пополнить баланс?", "Откройте Кошелёк → Пополнить, выберите сеть и отправьте USDT на показанный адрес. Зачисление обычно занимает около минуты."),
          ("Что такое кредитное плечо?", "Плечо увеличивает размер позиции относительно маржи. При 20× маржа 25 USDT открывает позицию на 500 USDT — и прибыль, и убыток растут в 20 раз."),
          ("Как работает торговый бот?", "Бот выбирает сетап с TP/SL внутри и торгует на ваш баланс в течение сессии. Остановить его можно в любой момент."),
          ("Когда начисляются 2% в месяц?", "Раз в месяц на баланс кошелька. Уровень зависит от суммы на балансе — см. Условия начисления."),
          ("Как вывести средства?", "Кошелёк → Вывести. Укажите сеть, адрес и сумму, затем подтвердите вывод в Telegram.")]
    for i, (q, a) in enumerate(qa):
        op = ' open=""' if i == 0 else ""
        h += f'<details{op}><summary>{q}<span class="mu">{ic("chev", 18)}</span></summary><p>{a}</p></details>'
    h += '</div></section></div>'
    return ("guide", "Гид и поддержка", h, None)

DOCS = [("terms-of-use", "Пользовательское соглашение"), ("privacy", "Политика конфиденциальности"), ("risk", "Уведомление о рисках")]

def s_consent(demo=True):
    checked = [True, True, True, False] if demo else [False] * 4
    items = [("Я принимаю <a href=\"#legal\">Пользовательское соглашение</a>", "c-terms"),
             ("Я ознакомился с <a href=\"#legal\">Политикой конфиденциальности</a> и согласен на обработку моих данных", "c-privacy"),
             ("Я понимаю <a href=\"#legal\">риски торговли</a> с кредитным плечом: можно потерять весь депозит", "c-risk"),
             ("Мне исполнилось 18 лет", "c-age")]
    h = ('<div class="screen no-nav" style="min-height:844px;padding-top:28px">'
         f'<div class="col" style="align-items:center;text-align:center;gap:14px;padding:12px 0 6px">{logo(72, 42)}'
         '<div><h1 class="h t28">Добро пожаловать<br>в WhaleUnion</h1>'
         '<p class="lbl t13" style="margin-top:8px;line-height:1.5">Перед первым входом примите условия.<br>Это нужно сделать один раз.</p></div></div>'
         '<form class="card divide" style="padding:2px 16px" aria-label="Согласие с условиями" data-consent-form="">')
    for (text, cid), on in zip(items, checked):
        c = ' checked=""' if on else ""
        h += (f'<label class="consent" for="{cid}"><input type="checkbox" id="{cid}" required=""{c}>'
              f'<span class="box" aria-hidden="true">{ic("check", 16, 3)}</span><span>{text}</span></label>')
    h += ('</form>'
          '<label class="consent card tight" for="c-all" style="padding:12px 14px"><input type="checkbox" id="c-all" data-consent-all="">'
          f'<span class="box" aria-hidden="true">{ic("check", 16, 3)}</span><span class="b">Принять всё</span></label>'
          '<div class="col gap8" style="margin-top:auto">'
          f'<button type="submit" class="btn btn-pri lg btn-block" data-consent-submit="" disabled="">Войти на биржу</button>'
          '<p class="lbl" style="text-align:center" data-consent-hint="">Отметьте все пункты, чтобы продолжить</p></div>'
          f'<div class="row gap8 lbl t12" style="justify-content:center">{ic("lock", 14)}Мы не передаём ваши данные третьим лицам без вашего согласия</div></div>')
    return ("consent", "Согласие при первом входе", h, None)

def s_legal():
    h = '<div class="screen no-nav">' + topbar("Документы", "consent")
    h += seg(["Соглашение", "Конфиденциальность", "Риски"], 1, True)
    h += ('<div class="row gap8"><span class="chip">Редакция 1.0</span><span class="chip">от [ДАТА]</span><span class="grow"></span>'
          f'<button type="button" class="ib bare" aria-label="Скачать PDF">{ic("download", 18)}</button></div>')
    h += '<article class="card doc"><h2 class="h t20" style="margin-bottom:12px">Политика конфиденциальности</h2>'
    for title, body in [("1. Какие данные мы получаем", "Данные Telegram-профиля (ID, имя пользователя, язык), история операций и сделок, адреса кошельков для пополнения и вывода, технические данные устройства."),
                        ("2. Зачем мы их используем", "Чтобы открыть и вести ваш счёт, исполнять сделки, проводить пополнения и выводы, начислять бонусы, отвечать в поддержке и защищать аккаунт от мошенничества."),
                        ("3. Хранение и защита", '<span class="ph">[Где и сколько хранятся данные, как защищены — заполняет юрист]</span>'),
                        ("4. Передача третьим лицам", '<span class="ph">[Кому и в каких случаях передаются данные: платёжные провайдеры, ликвидность, госорганы по запросу]</span>'),
                        ("5. Ваши права", "Вы можете запросить копию своих данных, исправить их или удалить аккаунт, написав в поддержку."),
                        ("6. Контакты", '<span class="ph">[Юридическое лицо, адрес, e-mail для запросов по данным]</span>')]:
        h += f'<h3>{title}</h3><p>{body}</p>'
    h += '</article>'
    h += (f'<div class="card tight row gap10" style="align-items:flex-start;background:rgba(245,184,61,.10);border-color:rgba(245,184,61,.35)"><span style="color:var(--gold)">{ic("info", 20)}</span>'
          '<div class="t13">Текст — шаблон структуры. Окончательную редакцию всех трёх документов должен подготовить юрист.</div></div>')
    h += '<a href="#consent" class="btn btn-sec btn-block plain" style="font-weight:800!important">Вернуться к согласию</a></div>'
    return ("legal", "Документы", h, None)

def all_screens(theme, demo=True, spa=False):
    import onboarding as OB
    import terminal as T
    pre = [s_splash()]
    pre += [OB.s_onboarding_all()] if spa else [OB.s_onboarding_slide(i) for i in range(OB.N)]
    main = [s_consent(demo), s_legal(), s_home(), s_wallet(), s_deposit(), s_withdraw(), s_assets(), T.s_futures2(), s_spot(), s_pairs(), s_bot(),
            s_strategies(), s_history(), s_share(), s_referrals(), s_terms(), s_notifications(), s_profile(theme), OB.s_help()]
    if spa:
        return pre + main
    by = {x[0]: x for x in main}
    tips = []
    for key in ["home", "assets", "futures", "referrals", "wallet"]:
        sid, title, html, navi = by[key]
        tips.append((f"tip-{key}", f"Подсказка · {OB.COACH[key][1]}", html + OB.coach_html(key, key in ("assets", "futures")), navi))
    return pre + main + T.canvas_screens()[1:] + tips
