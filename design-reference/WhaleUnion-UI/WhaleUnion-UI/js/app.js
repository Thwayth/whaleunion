/* WhaleUnion — логика прототипа: роутинг по hash, табы, переключатели, тема, Telegram WebApp.
   Без зависимостей. Подключается в конце index.html. */
(function () {
  'use strict';

  var app = document.querySelector('.app');
  var nav = document.querySelector('.nav');
  var tg = window.Telegram && window.Telegram.WebApp;
  var ROOT_SCREENS = ['home', 'assets', 'futures', 'spot', 'referrals', 'wallet', 'consent', 'onboarding'];
  var OPEN_SCREENS = ['splash', 'onboarding', 'consent', 'legal'];      // доступны без согласия
  var CONSENT_KEY = 'wu-consent';
  var CONSENT_VERSION = '1.0';                             // поменяйте при новой редакции документов — пользователей попросит принять снова

  function hasConsent() {
    try { var c = JSON.parse(load(CONSENT_KEY, 'null')); return !!c && c.version === CONSENT_VERSION; }
    catch (e) { return false; }
  }

  /* ---------- хранилище (может быть недоступно в некоторых WebView) ---------- */
  function load(key, fallback) {
    try { return localStorage.getItem(key) || fallback; } catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, value); } catch (e) { /* ignore */ }
  }

  /* ---------- вибрация ---------- */
  function haptic(kind) {
    if (load('wu-haptics', 'on') !== 'on') return;
    if (tg && tg.HapticFeedback) {
      if (kind === 'select') tg.HapticFeedback.selectionChanged();
      else tg.HapticFeedback.impactOccurred(kind || 'light');
    }
  }

  /* ---------- тема ---------- */
  function cssVar(name) {
    return getComputedStyle(app).getPropertyValue(name).trim();
  }
  function applyTheme(theme) {
    app.setAttribute('data-theme', theme);
    document.documentElement.style.background = cssVar('--bg');
    save('wu-theme', theme);
    document.querySelectorAll('[data-theme-option]').forEach(function (b) {
      var on = b.getAttribute('data-theme-option') === theme;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    if (tg && tg.CloudStorage) { try { tg.CloudStorage.setItem('wu-theme', theme); } catch (e) { /* ignore */ } }
    if (tg) {
      try {
        tg.setHeaderColor(cssVar('--bg'));
        tg.setBackgroundColor(cssVar('--bg'));
        if (tg.setBottomBarColor) tg.setBottomBarColor(cssVar('--bg'));
      } catch (e) { /* старые клиенты */ }
    }
  }

  /* ---------- роутинг ---------- */
  function show(id) {
    if (!hasConsent() && OPEN_SCREENS.indexOf(id) === -1) { id = 'consent'; history.replaceState(null, '', '#consent'); }
    var target = document.querySelector('[data-screen="' + id + '"]') || document.querySelector('[data-screen="home"]');
    document.querySelectorAll('[data-screen]').forEach(function (s) { s.classList.toggle('active', s === target); });
    var navIndex = target.getAttribute('data-nav');
    nav.style.display = navIndex === '' ? 'none' : '';
    nav.querySelectorAll('a').forEach(function (a, i) { a.classList.toggle('on', String(i) === navIndex); });
    window.scrollTo(0, 0);
    var sid = target.getAttribute('data-screen');
    if (sid === 'onboarding') obGo(pendingSlide || 0);
    pendingSlide = 0;
    maybeCoach(sid);
    if (tg && tg.BackButton) {
      if (ROOT_SCREENS.indexOf(target.getAttribute('data-screen')) === -1) tg.BackButton.show();
      else tg.BackButton.hide();
    }
  }
  function route() {
    show((location.hash || '#home').slice(1));
  }

  /* ---------- онбординг «Ваш личный океан» ---------- */
  var ob = document.querySelector('[data-screen="onboarding"]');
  var obSlides = ob ? Array.prototype.slice.call(ob.querySelectorAll('.ob-slide')) : [];
  var obBars = ob ? Array.prototype.slice.call(ob.querySelectorAll('.ob-bars i')) : [];
  var obNext = ob ? ob.querySelector('[data-ob-next]') : null;
  var obIndex = 0, pendingSlide = 0, SLIDE_MS = 7000;

  function obGo(i) {
    if (!ob) return;
    obIndex = Math.max(0, Math.min(i, obSlides.length - 1));
    obSlides.forEach(function (sl, k) { sl.classList.toggle('active', k === obIndex); });
    obBars.forEach(function (b, k) {
      b.className = k < obIndex ? 'done' : (k === obIndex ? 'cur' : '');
      b.innerHTML = '';
      if (k === obIndex) {
        var span = document.createElement('span');
        span.style.width = '0';
        span.style.animation = 'ob-bar-fill ' + SLIDE_MS + 'ms linear forwards';
        span.addEventListener('animationend', function () { obAdvance(); });
        b.appendChild(span);
      }
    });
    if (obNext) obNext.textContent = obIndex === obSlides.length - 1 ? 'Начать' : 'Далее';
  }
  function obAdvance() {
    if (location.hash !== '#onboarding') return;
    if (obIndex < obSlides.length - 1) obGo(obIndex + 1); else obFinish();
  }
  function obFinish() {
    save('wu-onboarded', '1');
    location.hash = hasConsent() ? '#home' : '#consent';
  }
  function obPause(p) {
    var cur = ob && ob.querySelector('.ob-bars i.cur span');
    if (cur) cur.style.animationPlayState = p ? 'paused' : 'running';
  }
  if (ob) {
    var sx = 0, holdT = 0;
    ob.addEventListener('pointerdown', function (e) {
      if (!e.target.closest('.ob-stage')) return;
      sx = e.clientX; holdT = Date.now(); obPause(true);
    });
    ob.addEventListener('pointerup', function (e) {
      if (!holdT) return;
      obPause(false);
      var dx = e.clientX - sx, held = Date.now() - holdT; holdT = 0;
      if (Math.abs(dx) > 50) { obGo(obIndex + (dx < 0 ? 1 : -1)); haptic('select'); return; }
      if (held > 350) return; // удержание = пауза
      var r = e.target.closest('.ob-stage').getBoundingClientRect();
      if (e.clientX - r.left < r.width / 3) obGo(obIndex - 1); else obAdvance();
      haptic('select');
    });
  }

  /* ---------- терминал ---------- */
  function setSide(side) {
    var sh = document.querySelector('[data-sheet="order"]'); if (!sh) return;
    sh.querySelectorAll('.side button').forEach(function (b) { b.classList.toggle('on', b.classList.contains(side)); });
    var btn = sh.querySelector('.panel > .btn.lg');
    if (btn) {
      btn.classList.toggle('btn-long', side === 'long'); btn.classList.toggle('btn-short', side === 'short');
      var t = btn.querySelector('.t16'); if (t) t.textContent = side === 'long' ? 'Открыть лонг' : 'Открыть шорт';
    }
  }
  function openOrder(side) {
    var sh = document.querySelector('[data-sheet="order"]'); if (!sh) return;
    setSide(side); sh.classList.add('show');
  }
  document.addEventListener('click', function (e) {
    if (e.target.classList && e.target.classList.contains('coach-dim') && e.target.closest('.tsheet')) e.target.closest('.tsheet').classList.remove('show');
  }, true);

  /* ---------- подсказки на страницах ---------- */
  function seenTips() { try { return JSON.parse(load('wu-tips', '[]')); } catch (e) { return []; } }
  function maybeCoach(id) {
    document.querySelectorAll('.coach.show').forEach(function (c) { c.classList.remove('show'); });
    if (!hasConsent()) return;
    var key = id === 'spot' ? 'futures' : id;
    var c = document.querySelector('[data-coach="' + key + '"]');
    if (!c || seenTips().indexOf(key) !== -1) return;
    setTimeout(function () { c.classList.add('show'); }, 350);
  }
  function closeCoach(c) {
    if (!c) return;
    c.classList.remove('show');
    var list = seenTips(); var key = c.getAttribute('data-coach');
    if (list.indexOf(key) === -1) { list.push(key); save('wu-tips', JSON.stringify(list)); }
  }

  /* ---------- делегирование кликов ---------- */
  document.addEventListener('click', function (e) {
    if (e.target.classList && e.target.classList.contains('coach-dim')) { closeCoach(e.target.closest('.coach')); return; }
    var el = e.target.closest('button, a');
    if (!el || !app.contains(el)) return;

    // онбординг
    if (el.hasAttribute('data-ob-next')) { haptic('light'); obAdvance(); return; }
    if (el.hasAttribute('data-ob-skip')) { haptic('light'); obFinish(); return; }
    if (el.hasAttribute('data-slide')) { pendingSlide = parseInt(el.getAttribute('data-slide'), 10) || 0; if (location.hash === '#onboarding') obGo(pendingSlide); }

    // терминал: шторки ордера и закрытия позиции
    if (el.hasAttribute('data-open-order')) { openOrder(el.getAttribute('data-open-order')); haptic('medium'); return; }
    if (el.hasAttribute('data-open-close')) { var cs = document.querySelector('[data-sheet="close"]'); if (cs) cs.classList.add('show'); haptic('light'); return; }
    if (el.hasAttribute('data-close-sheet')) { var sh = el.closest('.tsheet'); if (sh) sh.classList.remove('show'); return; }
    if (el.parentElement && el.parentElement.classList.contains('side')) { setSide(el.classList.contains('long') ? 'long' : 'short'); haptic('select'); return; }
    if (el.parentElement && (el.parentElement.classList.contains('lev-presets') || el.parentElement.classList.contains('unitsw') || el.parentElement.classList.contains('group') || el.parentElement.classList.contains('tf') || el.parentElement.classList.contains('term-tabs'))) {
      Array.prototype.forEach.call(el.parentElement.children, function (b) { b.classList.toggle('on', b === el); });
      if (el.parentElement.classList.contains('lev-presets')) {
        var r = el.closest('.panel').querySelector('.range'); r.value = parseInt(el.textContent, 10); r.dispatchEvent(new Event('input'));
      }
      haptic('select'); return;
    }

    // закрыть подсказку
    if (el.hasAttribute('data-coach-ok')) { closeCoach(el.closest('.coach')); haptic('light'); return; }

    // выбор темы в Профиле
    if (el.hasAttribute('data-theme-option')) {
      applyTheme(el.getAttribute('data-theme-option'));
      haptic('select');
      return;
    }

    // «Назад» в шапке: возвращаемся туда, откуда пришли
    if (el.classList.contains('ib') && el.parentElement.classList.contains('topbar') && el.getAttribute('aria-label') === 'Назад' && history.length > 1) {
      e.preventDefault();
      history.back();
      return;
    }

    // вход после согласия
    if (el.hasAttribute('data-consent-submit')) {
      e.preventDefault();
      if (el.disabled) return;
      var record = { version: CONSENT_VERSION, acceptedAt: new Date().toISOString(),
                     docs: ['terms-of-use', 'privacy', 'risk', 'age-18'] };
      save(CONSENT_KEY, JSON.stringify(record));
      if (tg && tg.CloudStorage) { try { tg.CloudStorage.setItem(CONSENT_KEY, JSON.stringify(record)); } catch (err) { /* ignore */ } }
      // точка для бэкенда: сохраните согласие на сервере (обязательно для юридической силы)
      if (typeof window.WU_onConsentAccepted === 'function') window.WU_onConsentAccepted(record, tg && tg.initData);
      haptic('medium');
      location.hash = '#home';
      return;
    }

    // сегменты и пилюли: одна активная кнопка в группе
    var group = el.parentElement;
    if (group && (group.classList.contains('seg') || group.classList.contains('pills'))) {
      group.querySelectorAll('button').forEach(function (b) {
        b.classList.toggle('on', b === el);
        if (b.hasAttribute('aria-selected')) b.setAttribute('aria-selected', b === el ? 'true' : 'false');
      });
      if (group.hasAttribute('data-theme-switch')) {
        applyTheme(Array.prototype.indexOf.call(group.children, el) === 0 ? 'ocean' : 'mono');
      }
      // переключатель Фьючерсы / Спот в шапке торговли
      if (el.textContent.trim() === 'Спот' && location.hash !== '#spot') location.hash = '#spot';
      if (el.textContent.trim() === 'Фьючерсы' && location.hash !== '#futures') location.hash = '#futures';
      haptic('select');
      return;
    }

    // тумблеры
    if (el.classList.contains('toggle')) {
      var on = el.classList.toggle('on');
      el.setAttribute('aria-checked', on ? 'true' : 'false');
      if (el.getAttribute('aria-label') === 'Вибрация') save('wu-haptics', on ? 'on' : 'off');
      haptic('select');
      return;
    }

    // копирование
    if (el.hasAttribute('data-copy')) {
      var text = el.getAttribute('data-copy');
      if (navigator.clipboard) navigator.clipboard.writeText(text).catch(function () {});
      var old = el.innerHTML;
      el.textContent = 'Скопировано';
      setTimeout(function () { el.innerHTML = old; }, 1400);
      haptic('light');
      return;
    }

    // покупка / продажа — сильнее отклик
    if (el.classList.contains('btn-long') || el.classList.contains('btn-short')) haptic('medium');
    else haptic('light');
  });

  /* ---------- слайдер плеча ---------- */
  document.querySelectorAll('.range').forEach(function (r) {
    function upd() {
      var p = (r.value - r.min) / (r.max - r.min) * 100;
      r.style.setProperty('--p', p + '%');
      var out = r.closest('div').querySelector('.num.h');
      if (out) out.textContent = r.value + (r.max === '100' && r.step === '25' ? '%' : '×');
    }
    r.addEventListener('input', upd);
    upd();
  });

  /* ---------- согласие: галочки ---------- */
  var form = document.querySelector('[data-consent-form]');
  var all = document.querySelector('[data-consent-all]');
  var submit = document.querySelector('[data-consent-submit]');
  var hint = document.querySelector('[data-consent-hint]');
  function boxes() { return form ? Array.prototype.slice.call(form.querySelectorAll('input[type=checkbox]')) : []; }
  function syncConsent() {
    var done = boxes().every(function (b) { return b.checked; });
    if (submit) submit.disabled = !done;
    if (all) all.checked = done;
    if (hint) hint.textContent = done ? 'Всё готово' : 'Отметьте все пункты, чтобы продолжить';
  }
  if (form) form.addEventListener('change', function () { haptic('select'); syncConsent(); });
  if (all) all.addEventListener('change', function () {
    boxes().forEach(function (b) { b.checked = all.checked; });
    haptic('select'); syncConsent();
  });
  syncConsent();

  /* ---------- старт ---------- */
  applyTheme(load('wu-theme', app.getAttribute('data-theme') || 'ocean'));
  window.addEventListener('hashchange', route);

  if (tg) {
    tg.ready();
    tg.expand();
    if (tg.BackButton) tg.BackButton.onClick(function () { history.length > 1 ? history.back() : (location.hash = '#home'); });
  }

  if (!location.hash) {
    show('splash');
    setTimeout(function () {
      location.hash = load('wu-onboarded', '') !== '1' ? '#onboarding' : (hasConsent() ? '#home' : '#consent');
    }, 1200);
  } else {
    route();
  }
})();
