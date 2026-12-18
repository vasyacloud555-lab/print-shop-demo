/* Вариант 1 «Солнечный день»: каталог, заказ, форма расчёта, cookie. Без зависимостей. */
(function () {
  'use strict';

  var CART_KEY = 'pm_cart_v1';
  var COOKIE_KEY = 'pm_cookie_v1';
  var MAX_FILE_MB = 30;
  var FILE_EXT = ['pdf', 'png', 'jpg', 'jpeg', 'tif', 'tiff', 'ai', 'psd', 'cdr', 'eps', 'zip'];

  var DELIVERY = [
    { id: 'pickup', title: 'Самовывоз', note: 'Минск, адрес пункта выдачи уточняется', tariff: 'Тариф: уточняется' },
    { id: 'courier', title: 'Курьер по Минску', note: 'Доставка по городу', tariff: 'Тариф: уточняется' },
    { id: 'belarus', title: 'Доставка по РБ', note: 'Службой доставки в другие города', tariff: 'Тариф: уточняется' }
  ];
  var CONTACTS = [
    { id: 'telegram', title: 'Telegram', label: 'Ваш @username или номер телефона', ph: '@username' },
    { id: 'viber', title: 'Viber', label: 'Номер телефона в Viber', ph: '+375 ...' },
    { id: 'call', title: 'Звонок', label: 'Номер телефона', ph: '+375 ...' }
  ];

  /* ---------- утилиты ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function load(key, def) {
    try { var v = JSON.parse(localStorage.getItem(key)); return v == null ? def : v; } catch (e) { return def; }
  }
  function save(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* режим приватности */ } }

  /* ---------- состояние заказа ---------- */
  var state = load(CART_KEY, { items: [], delivery: '', contact: 'telegram' });
  if (!state || !Array.isArray(state.items)) state = { items: [], delivery: '', contact: 'telegram' };
  function persist() { save(CART_KEY, state); updateCount(); }
  function updateCount() {
    $all('[data-cart-count]').forEach(function (el) { el.textContent = state.items.length; });
  }

  /* ---------- toast ---------- */
  var toastEl, toastTimer;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      toastEl.setAttribute('role', 'status');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2600);
  }

  /* ---------- общие блоки форм ---------- */
  var ICON_X = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  function layoutBlock(p) {
    return '<fieldset><legend>Макет</legend>' +
      '<div class="file-box"><label class="lbl" for="' + p + '-file">Прикрепить файл макета</label>' +
      '<input type="file" id="' + p + '-file" accept=".pdf,.png,.jpg,.jpeg,.tif,.tiff,.ai,.psd,.cdr,.eps,.zip">' +
      '<p class="hint" id="' + p + '-filehint">PDF, PNG, JPG, TIFF, AI, PSD, CDR, EPS или ZIP до ' + MAX_FILE_MB + ' МБ. Желательно: CMYK, вылеты 3 мм, 300 dpi, шрифты в кривых. Мы проверяем только формат и размер файла.</p>' +
      '<div class="later-row"><button type="button" class="btn btn-outline" id="' + p + '-later" aria-pressed="false">Пришлю позже</button>' +
      '<span class="hint" style="margin:0">Можно отправить макет после расчёта.</span></div></div>' +
      '<div class="check"><input type="checkbox" id="' + p + '-design"><label for="' + p + '-design">Нужен дизайн: макета нет, помогите сделать</label></div>' +
      '<p class="error" id="' + p + '-layout-err" role="alert"></p></fieldset>';
  }
  function contactBlock(p) {
    var h = '<fieldset><legend>Как с вами связаться</legend><div class="opt-row">';
    CONTACTS.forEach(function (c) {
      h += '<label class="opt"><input type="radio" name="' + p + '-contact" value="' + c.id + '"' + (c.id === state.contact ? ' checked' : '') + '><span class="opt-box"><b>' + c.title + '</b></span></label>';
    });
    h += '</div><div class="field" style="margin-top:12px"><label for="' + p + '-cval" id="' + p + '-clabel">Контакт</label>' +
      '<input type="text" id="' + p + '-cval" autocomplete="tel" maxlength="60"></div>' +
      '<div class="field"><label for="' + p + '-name">Имя (по желанию)</label><input type="text" id="' + p + '-name" autocomplete="name" maxlength="60"></div>' +
      '<p class="error" id="' + p + '-contact-err" role="alert"></p></fieldset>';
    return h;
  }
  function consentBlock(p) {
    return '<div class="check"><input type="checkbox" id="' + p + '-consent">' +
      '<label for="' + p + '-consent">Я согласен на обработку персональных данных в соответствии с <a href="privacy.html" target="_blank" rel="noopener">политикой конфиденциальности</a> (Закон РБ № 99-З)</label></div>' +
      '<p class="error" id="' + p + '-consent-err" role="alert"></p>';
  }

  /* ---------- панели ---------- */
  var overlay, cartEl, quoteEl, lastFocus, openDrawer = null;

  function buildDrawers() {
    overlay = document.createElement('div');
    overlay.className = 'overlay';
    document.body.appendChild(overlay);

    cartEl = document.createElement('aside');
    cartEl.className = 'drawer';
    cartEl.id = 'cart-drawer';
    cartEl.setAttribute('role', 'dialog');
    cartEl.setAttribute('aria-modal', 'true');
    cartEl.setAttribute('aria-labelledby', 'cart-title');
    cartEl.innerHTML =
      '<div class="drawer-head"><h2 id="cart-title">Ваш заказ</h2><button type="button" class="icon-btn" data-close aria-label="Закрыть заказ">' + ICON_X + '</button></div>' +
      '<form class="drawer-body" id="cart-form" novalidate></form>';
    document.body.appendChild(cartEl);

    quoteEl = document.createElement('aside');
    quoteEl.className = 'drawer';
    quoteEl.id = 'quote-drawer';
    quoteEl.setAttribute('role', 'dialog');
    quoteEl.setAttribute('aria-modal', 'true');
    quoteEl.setAttribute('aria-labelledby', 'quote-title');
    quoteEl.innerHTML =
      '<div class="drawer-head"><h2 id="quote-title">Узнать стоимость</h2><button type="button" class="icon-btn" data-close aria-label="Закрыть форму">' + ICON_X + '</button></div>' +
      '<form class="drawer-body" id="quote-form" novalidate>' +
      '<p class="hint" style="margin:0 0 14px">Укажите, что печатаем, и как с вами связаться. Цену называем после расчёта, в BYN.</p>' +
      '<div class="field"><label for="q-product">Что печатаем</label><select id="q-product"></select></div>' +
      '<div class="field"><label for="q-tirage">Тираж</label><select id="q-tirage"><option>Пока не знаю</option><option>До 100 шт.</option><option>100–500 шт.</option><option>500–1000 шт.</option><option>Больше 1000 шт.</option><option>Другой (напишу в комментарии)</option></select></div>' +
      '<div class="field"><label for="q-size">Размер или комментарий</label><textarea id="q-size" maxlength="500" placeholder="Например: A5, двусторонние, ламинация"></textarea></div>' +
      layoutBlock('q') +
      '<fieldset><legend>Получение</legend><div class="opt-grid" id="q-delivery"></div></fieldset>' +
      contactBlock('q') + consentBlock('q') +
      '<button type="submit" class="btn btn-primary btn-block">Отправить запрос</button>' +
      '</form>';
    document.body.appendChild(quoteEl);

    // варианты доставки в форме запроса (необязательно)
    var qd = $('#q-delivery', quoteEl);
    qd.innerHTML = '<label class="opt"><input type="radio" name="q-deliv" value="" checked><span class="opt-box"><b>Пока не решил</b></span></label>' + deliveryOpts('q-deliv', '');

    overlay.addEventListener('click', closeDrawer);
    $all('[data-close]').forEach(function (b) { b.addEventListener('click', closeDrawer); });
    document.addEventListener('keydown', function (e) {
      if (!openDrawer) return;
      if (e.key === 'Escape') { closeDrawer(); return; }
      if (e.key === 'Tab') trapFocus(e);
    });

    wireLayout('q');
    wireContact('q');
    $('#quote-form').addEventListener('submit', submitQuote);
  }

  function deliveryOpts(name, current) {
    return DELIVERY.map(function (d) {
      return '<label class="opt"><input type="radio" name="' + name + '" value="' + d.id + '"' + (d.id === current ? ' checked' : '') + '><span class="opt-box"><b>' + d.title + '</b><small>' + d.note + '. ' + d.tariff + '</small></span></label>';
    }).join('');
  }

  function trapFocus(e) {
    var f = $all('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select, textarea', openDrawer)
      .filter(function (el) { return el.offsetParent !== null; });
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  function showDrawer(el) {
    if (openDrawer && openDrawer !== el) hideDrawer(openDrawer);
    lastFocus = document.activeElement;
    el.classList.add('open');
    overlay.classList.add('show');
    document.body.classList.add('lock');
    openDrawer = el;
    var c = $('[data-close]', el);
    if (c) c.focus();
  }
  function hideDrawer(el) { el.classList.remove('open'); }
  function closeDrawer() {
    if (!openDrawer) return;
    hideDrawer(openDrawer);
    overlay.classList.remove('show');
    document.body.classList.remove('lock');
    openDrawer = null;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  /* ---------- макет и контакты (общая логика) ---------- */
  var laterState = { q: false, c: false };
  function wireLayout(p) {
    var file = $('#' + p + '-file'), later = $('#' + p + '-later'), hint = $('#' + p + '-filehint'), err = $('#' + p + '-layout-err');
    file.addEventListener('change', function () {
      err.textContent = '';
      var f = file.files[0];
      if (!f) return;
      var ext = f.name.split('.').pop().toLowerCase();
      if (FILE_EXT.indexOf(ext) < 0) { err.textContent = 'Формат .' + ext + ' не подходит. Допустимы: ' + FILE_EXT.join(', ') + '.'; file.value = ''; return; }
      if (f.size > MAX_FILE_MB * 1024 * 1024) { err.textContent = 'Файл больше ' + MAX_FILE_MB + ' МБ. Отправьте его позже или по ссылке на облако.'; file.value = ''; return; }
      laterState[p] = false; later.setAttribute('aria-pressed', 'false');
      hint.textContent = 'Выбран файл: ' + f.name + ' (' + (f.size / 1048576).toFixed(1) + ' МБ).';
    });
    later.addEventListener('click', function () {
      laterState[p] = !laterState[p];
      later.setAttribute('aria-pressed', laterState[p]);
      if (laterState[p]) { file.value = ''; err.textContent = ''; }
    });
  }
  function wireContact(p) {
    var radios = $all('input[name="' + p + '-contact"]');
    function sync() {
      var v = (radios.filter(function (r) { return r.checked; })[0] || radios[0]).value;
      var c = CONTACTS.filter(function (x) { return x.id === v; })[0];
      $('#' + p + '-clabel').textContent = c.label;
      $('#' + p + '-cval').placeholder = c.ph;
      state.contact = v; save(CART_KEY, state);
    }
    radios.forEach(function (r) { r.addEventListener('change', sync); });
    sync();
  }
  function checkCommon(p) {
    var ok = true;
    var file = $('#' + p + '-file').files[0];
    var design = $('#' + p + '-design').checked;
    var layoutErr = $('#' + p + '-layout-err');
    if (!file && !laterState[p] && !design) {
      if (!layoutErr.textContent) layoutErr.textContent = 'Прикрепите файл, нажмите «Пришлю позже» или отметьте «Нужен дизайн».';
      ok = false;
    } else if (!layoutErr.textContent || /Прикрепите/.test(layoutErr.textContent)) layoutErr.textContent = '';
    var cv = $('#' + p + '-cval'), ce = $('#' + p + '-contact-err');
    if (cv.value.trim().length < 4) { ce.textContent = 'Укажите контакт, чтобы мы могли ответить.'; cv.classList.add('field-err'); ok = false; }
    else { ce.textContent = ''; cv.classList.remove('field-err'); }
    var cons = $('#' + p + '-consent'), cerr = $('#' + p + '-consent-err');
    if (!cons.checked) { cerr.textContent = 'Без согласия на обработку персональных данных отправить нельзя.'; ok = false; }
    else cerr.textContent = '';
    return ok;
  }
  function successHtml(title, text) {
    return '<div class="success"><svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M8 12.5l3 3 5-6"/></svg>' +
      '<h3 tabindex="-1" id="ok-title">' + title + '</h3><p>' + text + '</p><button type="button" class="btn btn-primary" data-close>Закрыть</button></div>';
  }
  function bindClose(root) { $all('[data-close]', root).forEach(function (b) { b.onclick = closeDrawer; }); }

  /* ---------- форма «Узнать стоимость» ---------- */
  function openQuote(product) {
    resetQuote();
    var sel = $('#q-product');
    var names = productNames();
    if (names.indexOf(product) < 0) names.push(product);
    sel.innerHTML = names.map(function (n) { return '<option' + (n === product ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('');
    showDrawer(quoteEl);
  }
  function productNames() {
    var n = $all('.card[data-name]').map(function (c) { return c.getAttribute('data-name'); });
    if (!n.length) n = ['Визитки', 'Листовки и флаеры', 'Буклеты', 'Баннеры и широкоформатная печать', 'Наклейки и этикетки', 'Брошюры и каталоги', 'Календари', 'Печать на одежде и сувениры'];
    return n;
  }
  function submitQuote(e) {
    e.preventDefault();
    if (!checkCommon('q')) return;
    // ЗАГЛУШКА: здесь подключить отправку на сервер/в мессенджер (fetch). Персональные данные в localStorage не пишем.
    var form = $('#quote-form');
    form.hidden = true;
    var box = document.createElement('div');
    box.className = 'drawer-body';
    box.id = 'q-success';
    box.innerHTML = successHtml('Запрос принят', 'Свяжемся с вами выбранным способом и назовём стоимость в BYN после расчёта.');
    form.parentNode.appendChild(box);
    bindClose(box);
    $('#ok-title', box).focus();
  }
  function resetQuote() {
    var old = $('#q-success'); if (old) old.remove();
    var form = $('#quote-form');
    form.hidden = false;
    form.reset();
    laterState.q = false;
    $('#q-later').setAttribute('aria-pressed', 'false');
    $('#q-filehint').textContent = 'PDF, PNG, JPG, TIFF, AI, PSD, CDR, EPS или ZIP до ' + MAX_FILE_MB + ' МБ. Желательно: CMYK, вылеты 3 мм, 300 dpi, шрифты в кривых. Мы проверяем только формат и размер файла.';
    $all('.error', form).forEach(function (p) { p.textContent = ''; });
    $all('.field-err', form).forEach(function (p) { p.classList.remove('field-err'); });
    var ch = $('input[name="q-contact"][value="' + state.contact + '"]'); if (ch) { ch.checked = true; ch.dispatchEvent(new Event('change')); }
  }

  /* ---------- корзина ---------- */
  function addItem(name) {
    var exists = state.items.some(function (i) { return i.name === name; });
    if (exists) { toast('«' + name + '» уже в заказе'); return; }
    state.items.push({ name: name, note: '' });
    persist();
    toast('Добавлено в заказ: ' + name);
  }

  function renderCart() {
    var form = $('#cart-form');
    var cur = {
      cval: ($('#c-cval') || {}).value || '', name: ($('#c-name') || {}).value || ''
    };
    if (!state.items.length) {
      form.innerHTML = '<div class="cart-empty"><svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4h2l2.4 11h10.2L20 7H6.2"/><circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/></svg>' +
        '<h3>Заказ пока пуст</h3><p>Добавьте позиции из каталога кнопкой «В заказ».</p>' +
        '<a class="btn btn-primary" href="index.html#catalog" data-close-link>Перейти в каталог</a></div>';
      $all('[data-close-link]', form).forEach(function (a) { a.addEventListener('click', closeDrawer); });
      return;
    }
    var items = state.items.map(function (it, i) {
      return '<li class="cart-item"><div class="cart-item-top"><div><strong>' + esc(it.name) + '</strong><br><span class="status">Расчёт по запросу</span></div>' +
        '<button type="button" class="remove-btn" data-remove="' + i + '" aria-label="Убрать из заказа: ' + esc(it.name) + '">Убрать</button></div>' +
        '<label class="visually-hidden" for="note-' + i + '">Тираж и размер для: ' + esc(it.name) + '</label>' +
        '<input type="text" id="note-' + i + '" data-note="' + i + '" maxlength="120" placeholder="Тираж и размер, если знаете" value="' + esc(it.note) + '"></li>';
    }).join('');
    form.innerHTML =
      '<fieldset><legend>Позиции (' + state.items.length + ')</legend><ul class="cart-items">' + items + '</ul></fieldset>' +
      '<fieldset><legend>Как получить</legend><div class="opt-grid">' + deliveryOpts('c-deliv', state.delivery) + '</div>' +
      '<p class="hint">Доставка считается отдельно и не входит в стоимость печати. <a href="delivery.html">Доставка и оплата</a></p>' +
      '<p class="error" id="c-deliv-err" role="alert"></p></fieldset>' +
      layoutBlock('c') + contactBlock('c') + consentBlock('c') +
      '<div class="total-line"><span>Итого</span><span>Расчёт по запросу</span></div>' +
      '<p class="hint" style="margin-bottom:12px">Стоимость в BYN сообщим после расчёта, до оплаты.</p>' +
      '<button type="submit" class="btn btn-primary btn-block">Отправить заказ на расчёт</button>' +
      '<button type="button" class="btn btn-outline btn-block" id="clear-cart" style="margin-top:8px">Очистить заказ</button>';

    laterState.c = false;
    wireLayout('c'); wireContact('c');
    $('#c-cval').value = cur.cval; $('#c-name').value = cur.name;

    $all('[data-remove]', form).forEach(function (b) {
      b.addEventListener('click', function () {
        state.items.splice(+b.getAttribute('data-remove'), 1); persist(); renderCart();
        var f = $('.remove-btn', form) || $('a[data-close-link]', form); if (f) f.focus();
      });
    });
    $all('[data-note]', form).forEach(function (inp) {
      inp.addEventListener('input', function () { state.items[+inp.getAttribute('data-note')].note = inp.value; save(CART_KEY, state); });
    });
    $all('input[name="c-deliv"]', form).forEach(function (r) {
      r.addEventListener('change', function () { state.delivery = r.value; save(CART_KEY, state); $('#c-deliv-err').textContent = ''; });
    });
    $('#clear-cart').addEventListener('click', function () { state.items = []; persist(); renderCart(); toast('Заказ очищен'); });
  }

  function submitCart(e) {
    e.preventDefault();
    if (!state.items.length) return;
    var ok = true;
    if (!state.delivery) { $('#c-deliv-err').textContent = 'Выберите способ получения.'; ok = false; }
    if (!checkCommon('c')) ok = false;
    if (!ok) return;
    // ЗАГЛУШКА: здесь подключить отправку заказа (fetch). Контакты не сохраняем.
    var form = $('#cart-form');
    state.items = []; state.delivery = ''; persist();
    form.innerHTML = successHtml('Заказ отправлен на расчёт', 'Свяжемся с вами выбранным способом, назовём стоимость в BYN и условия доставки.');
    bindClose(form);
    $('#ok-title').focus();
  }

  function openCart() { renderCart(); showDrawer(cartEl); }

  /* ---------- каталог: поиск и фильтр ---------- */
  var activeFilter = 'all';
  function norm(s) { return String(s).toLowerCase().replace(/ё/g, 'е'); }
  function applyCatalog(q) {
    var cards = $all('.card[data-cat]');
    if (!cards.length) return;
    var words = norm(q || '').split(/[^a-zа-я0-9]+/).filter(function (w) { return w.length > 1; })
      .map(function (w) { return w.length > 5 ? w.slice(0, w.length - 2) : (w.length > 3 ? w.slice(0, w.length - 1) : w); });
    var shown = 0;
    cards.forEach(function (c) {
      var hay = norm(c.getAttribute('data-name') + ' ' + c.getAttribute('data-kw'));
      var okCat = activeFilter === 'all' || c.getAttribute('data-cat') === activeFilter;
      var okQ = !words.length || words.some(function (w) { return hay.indexOf(w) >= 0; });
      c.hidden = !(okCat && okQ);
      if (!c.hidden) shown++;
    });
    $('#empty-note').hidden = shown > 0;
    $('#result-status').textContent = shown ? 'Найдено позиций: ' + shown : 'Ничего не найдено';
  }
  function setFilter(f) {
    activeFilter = f;
    $all('[data-filter]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-filter') === f); });
  }
  function initCatalog() {
    if (!$('#product-grid')) return;
    var input = $('#q');
    function run(q, scroll) {
      input.value = q;
      setFilter('all');
      $all('#quick-chips .chip').forEach(function (c) { c.setAttribute('aria-pressed', !!q && c.getAttribute('data-q') === q); });
      applyCatalog(q);
      if (scroll) $('#catalog').scrollIntoView({ behavior: 'smooth' });
    }
    $('#search-form').addEventListener('submit', function (e) { e.preventDefault(); run(input.value, true); });
    $all('#quick-chips .chip, .ind-btn').forEach(function (b) {
      b.addEventListener('click', function () { run(b.getAttribute('data-q'), true); });
    });
    $all('[data-filter]').forEach(function (b) {
      b.addEventListener('click', function () { input.value = ''; setFilter(b.getAttribute('data-filter')); applyCatalog(''); });
    });
    $('#reset-search').addEventListener('click', function () { run('', false); });
  }

  /* ---------- cookie ---------- */
  var cookieBar;
  function initCookie() {
    cookieBar = document.createElement('div');
    cookieBar.className = 'cookie-bar';
    cookieBar.setAttribute('role', 'region');
    cookieBar.setAttribute('aria-label', 'Уведомление о cookie');
    cookieBar.innerHTML = '<div class="cookie-inner"><p>Сайт использует cookie и локальное хранилище браузера, чтобы запоминать ваш заказ и выбор. Подробнее в <a href="privacy.html">политике конфиденциальности</a>.</p>' +
      '<div class="cookie-btns"><button type="button" class="btn btn-outline" data-cookie="no">Отклонить</button><button type="button" class="btn btn-primary" data-cookie="yes">Принять</button></div></div>';
    document.body.appendChild(cookieBar);
    $all('[data-cookie]', cookieBar).forEach(function (b) {
      b.addEventListener('click', function () {
        var v = b.getAttribute('data-cookie') === 'yes' ? 'accepted' : 'declined';
        save(COOKIE_KEY, v);
        cookieBar.classList.remove('show');
        toast(v === 'accepted' ? 'Cookie приняты' : 'Cookie отклонены');
      });
    });
    if (!load(COOKIE_KEY, null)) cookieBar.classList.add('show');
    $all('[data-cookie-reset]').forEach(function (b) {
      b.addEventListener('click', function () { try { localStorage.removeItem(COOKIE_KEY); } catch (e) {} cookieBar.classList.add('show'); });
    });
  }

  /* ---------- мобильное меню ---------- */
  function initMenu() {
    var t = $('.menu-toggle'), n = $('#mobile-nav');
    if (!t || !n) return;
    t.addEventListener('click', function () {
      var open = n.classList.toggle('open');
      t.setAttribute('aria-expanded', open);
      t.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
    });
    $all('a', n).forEach(function (a) { a.addEventListener('click', function () { n.classList.remove('open'); t.setAttribute('aria-expanded', 'false'); }); });
  }

  /* ---------- запуск ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    buildDrawers();
    $('#cart-form').addEventListener('submit', submitCart);
    updateCount();
    initMenu();
    initCatalog();
    initCookie();
    document.addEventListener('click', function (e) {
      var t = e.target.closest('[data-add],[data-quote],[data-open-cart]');
      if (!t) return;
      if (t.hasAttribute('data-add')) addItem(t.getAttribute('data-add'));
      else if (t.hasAttribute('data-quote')) openQuote(t.getAttribute('data-quote'));
      else openCart();
    });
  });
})();
