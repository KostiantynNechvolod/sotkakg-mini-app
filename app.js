(function () {
  'use strict';

  const tg = window.Telegram && window.Telegram.WebApp;
  const initData = tg ? tg.initData : '';
  // ?demo — вигадані дані, без сервера: подивитись інтерфейс у звичайному браузері
  const demo = !initData && new URLSearchParams(location.search).has('demo');
  const $bar = document.getElementById('bar');
  const $view = document.getElementById('view');
  const state = { tab: 'day', date: today(), filter: '', q: '' };
  let seq = 0; // номер останнього запиту: відповіді на застарілі ігноруємо
  let timer = null;

  // ── Допоміжне ──

  /** Елемент. Тексти з таблиці йдуть лише через textContent, тож HTML у них не виконається. */
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v === null || v === undefined || v === false) return;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    el.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false));
    return el;
  }

  /** Сьогодні за Києвом, yyyy-MM-dd. */
  function today() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  }
  const toUa = iso => iso.split('-').reverse().join('.');
  const toIso = ua => ua.split('.').reverse().join('-');
  const utc = iso => new Date(iso + 'T00:00:00Z');
  const addDays = (iso, n) => new Date(utc(iso).getTime() + n * 864e5).toISOString().slice(0, 10);
  const fmt = (iso, opt) => new Intl.DateTimeFormat('uk-UA', Object.assign({ timeZone: 'UTC' }, opt)).format(utc(iso));
  const money = n => n === null || n === undefined ? '—' : n.toLocaleString('uk-UA') + ' ₴';

  function dayTitle(iso) {
    const d = fmt(iso, { day: 'numeric', month: 'long' });
    if (iso === today()) return 'Сьогодні, ' + d;
    if (iso === addDays(today(), -1)) return 'Вчора, ' + d;
    return fmt(iso, { weekday: 'short', day: 'numeric', month: 'long' });
  }

  function toast(text) {
    const t = document.getElementById('toast');
    t.textContent = text;
    t.classList.add('on');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => t.classList.remove('on'), 1600);
  }

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast('Скопійовано'); }
    catch (e) { toast('Не вдалося скопіювати'); }
  }

  // ── Сервер ──

  async function api(action, params) {
    if (demo) return window.DEMO(action, params);
    if (!initData) throw new Error('Відкрийте застосунок кнопкою в боті @SotkakgAdminBot');
    if (!window.API_URL) throw new Error('Сервер ще не підключено');
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 45000);
    let json;
    try {
      // text/plain — щоб браузер не надсилав preflight, якого Apps Script не підтримує
      const res = await fetch(window.API_URL, { method: 'POST', signal: ctl.signal,
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({}, params, { action, initData })) });
      json = await res.json();
    } catch (e) {
      throw new Error('Немає зв’язку із сервером');
    } finally { clearTimeout(t); }
    if (!json.ok) throw new Error(json.error || 'Помилка на сервері');
    return json.data;
  }

  async function load(action, params, render) {
    const my = ++seq;
    $view.replaceChildren(...Array.from({ length: 4 }, () => h('div', { class: 'skel' })));
    try {
      const data = await api(action, params);
      if (my === seq) render(data);
    } catch (e) {
      if (my !== seq) return;
      $view.replaceChildren(h('div', { class: 'state' }, e.message,
        h('button', { class: 'btn', onclick: () => load(action, params, render) }, 'Спробувати ще')));
    }
  }

  const empty = text => $view.replaceChildren(h('div', { class: 'state' }, text));

  // ── Спільні частини ──

  function dateBar(step, title) {
    const max = today();
    const go = iso => { if (!iso) return; state.date = iso > max ? max : iso; state.filter = ''; show(); };
    return h('div', { class: 'datebar' },
      h('button', { class: 'step', 'aria-label': 'Назад', onclick: () => go(addDays(state.date, -step)) }, '‹'),
      h('label', { class: 'pick' }, title,
        h('input', { type: 'date', value: state.date, max, 'aria-label': 'Обрати дату',
          onclick: e => { try { e.target.showPicker(); } catch (err) {} }, onchange: e => go(e.target.value) })),
      h('button', { class: 'step', 'aria-label': 'Вперед', disabled: state.date >= max, onclick: () => go(addDays(state.date, step)) }, '›'));
  }

  const figure = (value, label) => h('div', {}, h('b', {}, value), h('span', {}, label));
  const field = (label, value) => value ? h('div', { class: 'field' }, h('small', {}, label), value) : null;

  function actions(phone, ttn) {
    const isTtn = /\d{6}/.test(ttn);
    if (!phone && !isTtn) return null;
    return h('div', { class: 'actions' },
      phone && h('a', { class: 'btn main', href: 'tel:' + phone }, 'Подзвонити'),
      phone && h('button', { class: 'btn', onclick: () => copy(phone) }, '⧉ Номер'),
      isTtn && h('button', { class: 'btn', onclick: () => copy(ttn) }, '⧉ ТТН'));
  }

  function orderCard(o, withDate) {
    const ttn = o.cancelled ? 'Скасовано' : o.ttn || 'Без ТТН';
    return h('details', { class: 'card' + (o.cancelled ? ' cancelled' : '') },
      h('summary', {},
        h('div', { class: 'row' },
          h('span', { class: 'num' }, o.number + (withDate ? ' · ' + o.date : '')),
          h('span', { class: 'sum' }, money(o.sum))),
        h('div', { class: 'sub' }, h('span', { class: !o.ttn || o.cancelled ? 'bad' : null }, ttn), h('span', {}, o.payment)),
        h('div', { class: 'sub' }, h('span', {}, o.status || o.delivery), h('span', {}, o.source))),
      h('div', { class: 'body' },
        field('Замовлення', o.items),
        field('Дані клієнта', o.clientData),
        field('Клієнт', o.client),
        field('Доставка', o.delivery),
        o.upsell && field('Додатковий продаж', 'так'),
        field('Коментар', o.comment),
        actions(o.phone, o.ttn)));
  }

  // ── Екрани ──

  function showDay() {
    $bar.replaceChildren(dateBar(1, dayTitle(state.date)));
    load('day', { date: toUa(state.date) }, renderDay);
  }

  function renderDay(d) {
    if (!d.orders.length) return empty('За цей день замовлень немає');
    const t = d.totals;
    const list = h('div');
    const tests = { noTtn: o => !o.ttn && !o.cancelled, card: o => o.card && !o.cancelled };
    const chip = (key, label, warn) => h('button', { class: 'chip' + (warn ? ' warn' : ''), 'data-key': key,
      onclick: () => { state.filter = state.filter === key ? '' : key; draw(); } }, label);
    const chips = h('div', { class: 'chips' },
      t.noTtn > 0 && chip('noTtn', 'Без ТТН ' + t.noTtn, true),
      t.cardSum > 0 && chip('card', 'Карта'),
      Object.entries(t.byService).map(([name, n]) => chip('s:' + name, name + ' ' + n)));

    function draw() {
      chips.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.key === state.filter));
      const f = state.filter;
      const test = tests[f] || (f ? o => !o.cancelled && 's:' + o.service === f : () => true);
      list.replaceChildren(...d.orders.filter(test).map(o => orderCard(o)));
    }
    $view.replaceChildren(
      h('section', { class: 'summary' },
        h('div', { class: 'figures' }, figure(t.count, 'замовлень'), figure(money(t.sum), 'на суму'),
          figure(money(t.cardSum), 'карткою'), t.cancelled > 0 && figure(t.cancelled, 'скасовано')),
        chips), list);
    draw();
  }

  function showPickup() {
    $bar.replaceChildren(h('div', {}, h('h1', {}, 'Не забрали')));
    load('pickup', {}, d => {
      if (!d.parcels.length) return empty('Немає посилок, які лежать ' + d.minDays + ' дні і більше');
      $view.replaceChildren(
        h('p', { class: 'muted' }, 'Нова пошта, лежать ' + d.minDays + ' дні і більше: ' + d.parcels.length),
        ...d.parcels.map(p => h('article', { class: 'card parcel' },
          h('div', { class: 'row' }, h('span', { class: 'num' }, p.name), h('span', { class: 'sum bad' }, p.days + ' дн.')),
          h('div', { class: 'sub' }, h('span', {}, p.ttn), h('span', {}, p.number ? p.number + ' · ' + p.date : 'немає в таблиці')),
          actions(p.phone, p.ttn))));
    });
  }

  function showSearch() {
    const hint = 'Номер замовлення, телефон, ТТН або ім’я клієнта';
    const run = () => {
      clearTimeout(timer);
      const q = state.q.trim();
      if (!q) { seq++; return empty(hint); }
      load('search', { q }, d => {
        if (!d.orders.length) return empty('Нічого не знайдено');
        $view.replaceChildren(...d.orders.map(o => orderCard(o, true)),
          d.more ? h('p', { class: 'muted' }, 'Показано останні ' + d.orders.length + '. Уточніть запит') : '');
      });
    };
    const input = h('input', { type: 'search', value: state.q, placeholder: '№, телефон, ТТН, ім’я', 'aria-label': 'Пошук', enterkeyhint: 'search',
      oninput: e => { state.q = e.target.value; clearTimeout(timer); timer = setTimeout(run, 600); } });
    $bar.replaceChildren(h('form', { class: 'search', onsubmit: e => { e.preventDefault(); input.blur(); run(); } }, input));
    run();
    if (!state.q) input.focus();
  }

  function showWeek() {
    const monday = addDays(state.date, -((utc(state.date).getUTCDay() + 6) % 7));
    const short = iso => fmt(iso, { day: 'numeric', month: 'short' });
    $bar.replaceChildren(dateBar(7, short(monday) + ' – ' + short(addDays(monday, 6))));
    load('week', { date: toUa(state.date) }, d => {
      const t = d.totals;
      if (!t.count) return empty('За цей тиждень замовлень немає');
      const max = Math.max(...d.days.map(x => x.count));
      const rating = obj => h('dl', { class: 'list' }, Object.entries(obj).sort((a, b) => b[1] - a[1])
        .flatMap(([k, n]) => [h('dt', {}, k), h('dd', {}, String(n))]));
      $view.replaceChildren(
        h('section', { class: 'summary' }, h('div', { class: 'figures' }, figure(t.count, 'замовлень'), figure(money(t.sum), 'на суму'),
          figure(money(Math.round(t.sum / t.count)), 'середній чек'))),
        h('section', { class: 'summary' }, h('h2', {}, 'По днях'),
          h('div', { class: 'bars' }, d.days.map(x => h('button', {
            onclick: () => { state.date = toIso(x.date); state.filter = ''; open('day'); } },
            h('span', {}, fmt(toIso(x.date), { weekday: 'short', day: 'numeric' })),
            h('span', { class: 'track' }, bar(x.count / max)),
            h('span', { class: 'val' }, x.count ? x.count + ' · ' + money(x.sum) : '—'))))),
        h('section', { class: 'summary' }, h('h2', {}, 'Доставка'), rating(t.byService)),
        h('section', { class: 'summary' }, h('h2', {}, 'Звідки'), rating(t.bySource)));
    });
  }

  function bar(share) {
    if (!share) return null;
    const i = h('i');
    i.style.width = Math.round(share * 100) + '%';
    return i;
  }

  // ── Навігація ──

  function show() {
    clearTimeout(timer);
    document.querySelectorAll('#tabs button').forEach(b => {
      if (b.dataset.tab === state.tab) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    ({ day: showDay, pickup: showPickup, search: showSearch, week: showWeek })[state.tab]();
  }
  function open(tab) { state.tab = tab; window.scrollTo(0, 0); show(); }
  document.getElementById('tabs').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b) open(b.dataset.tab);
  });

  if (initData) {
    const theme = () => { document.documentElement.dataset.tg = tg.colorScheme; };
    theme();
    tg.onEvent('themeChanged', theme);
    tg.ready();
    tg.expand();
  }
  if (demo) {
    const s = document.createElement('script');
    s.src = 'demo.js';
    s.onload = show;
    document.head.append(s);
  } else show();
})();
