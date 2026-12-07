// Вигадані дані для перегляду інтерфейсу: index.html?demo. Справжніх клієнтів тут бути не повинно.
window.DEMO = function (action, p) {
  const base = { client: '', status: '', upsell: false, comment: '', card: false, cancelled: false };
  const now = new Intl.DateTimeFormat('uk-UA', { timeZone: 'Europe/Kyiv', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date());
  const date = p.date || now;
  const person = (name, n) => name + '\n+38000000000' + n + '\nНова Пошта, Київ, відділення 1';
  const orders = [
    { number: '№101', source: 'Пром', delivery: 'Нова пошта пром', service: 'Нова пошта', ttn: '20400000000001', status: 'Прямує до міста Київ',
      items: '• Протеїн банан 908 г - 1шт\n• Шейкер - 1шт', payment: 'КО', sum: 1469, clientData: person('Тестовий Клієнт', 1), phone: '+380000000001' },
    { number: '№102', source: 'Інста', client: 'demo_nick', delivery: 'Нова пошта', service: 'Нова пошта', ttn: '', upsell: true,
      items: '‼️ДП‼️ Креатин 600 г - 1шт', payment: 'карта', card: true, sum: 1306, clientData: person('Приклад Прикладенко', 2), phone: '+380000000002' },
    { number: '№103', source: 'Пром', delivery: 'Розетка пром', service: 'Розетка', ttn: '60000000003', comment: 'оплата частинами',
      items: '• BCAA лимон 400 г - 2шт', payment: 'промОплата', sum: 1890, clientData: person('Зразок Зразкова', 3), phone: '+380000000003' },
    { number: '№104', source: 'Інста', delivery: 'Укрпошта', service: 'Укрпошта', ttn: 'на пошті',
      items: '• Омега-3 90 капсул - 1шт', payment: 'КО', sum: 420, clientData: person('Демо <b>Демченко</b>', 4), phone: '+380000000004' },
    { number: '№105', source: 'Інста', delivery: 'Нова пошта', service: 'Нова пошта', ttn: 'скасовано', cancelled: true,
      items: '• Гейнер 3 кг - 1шт', payment: 'КО', sum: 980, clientData: person('Тест Тестенко', 5), phone: '+380000000005' },
  ].map(o => Object.assign({ date }, base, o));
  const totals = { count: 4, sum: 5085, cardSum: 1306, noTtn: 1, cancelled: 1,
    byService: { 'Нова пошта': 2, 'Розетка': 1, 'Укрпошта': 1 }, bySource: { 'Пром': 2, 'Інста': 2 } };

  let data;
  if (action === 'day') data = { date, orders, totals };
  if (action === 'search') {
    const q = p.q.toLowerCase();
    data = { more: false, orders: orders.filter(o => [o.number, o.ttn, o.clientData].join(' ').toLowerCase().includes(q)) };
  }
  if (action === 'pickup') data = { minDays: 3, parcels: [
    { ttn: '20400000000011', name: 'Тестовий Клієнт', days: 6, phone: '+380000000001', number: '№87', date: '01.12.2026' },
    { ttn: '20400000000012', name: 'Зразок Зразкова', days: 3, phone: '', number: '', date: '' }] };
  if (action === 'week') {
    const [d, m, y] = date.split('.').map(Number);
    const t = Date.UTC(y, m - 1, d);
    const mon = t - ((new Date(t).getUTCDay() + 6) % 7) * 864e5;
    const n = [32, 28, 24, 30, 26, 11, 0];
    data = { totals: { count: 151, sum: 181200, byService: { 'Нова пошта': 112, 'Розетка': 24, 'Укрпошта': 15 }, bySource: { 'Пром': 90, 'Інста': 61 } },
      days: n.map((count, i) => ({ date: new Date(mon + i * 864e5).toISOString().slice(0, 10).split('-').reverse().join('.'), count, sum: count * 1200 })) };
  }
  return new Promise(ok => setTimeout(() => ok(data), 250));
};
