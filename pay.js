/* Оплата з сайту: вхід через Telegram → сервер бота перевіряє людину → сторінка LiqPay.
   Доступ відкриває лише підписане повідомлення LiqPay серверу, а не ця сторінка. */
(function () {
  var API = 'https://telegrambot-backup-production.up.railway.app';
  var KEY = 'conna-login';
  var NAMES = { solo: 'Solo', team: 'Team' };
  var PRICES = { solo: '1 000 ₴', team: '2 000 ₴' };

  function $(id) { return document.getElementById(id); }
  function show(id, on) { $(id).hidden = !on; }
  function keep(v) { try { v ? sessionStorage.setItem(KEY, v) : sessionStorage.removeItem(KEY); } catch (e) {} }
  function kept() { try { return sessionStorage.getItem(KEY); } catch (e) { return null; } }

  var query = new URLSearchParams(location.search);
  var token = kept(), info = null, clientId = null, busy = false;
  var start = document.querySelector('input[name=plan][value="' + (query.get('plan') === 'team' ? 'team' : 'solo') + '"]');
  start.checked = true;
  function plan() { return document.querySelector('input[name=plan]:checked').value; }

  function message(text) { $('msg').textContent = text || ''; show('msg', !!text); }
  var OFFLINE = 'Не вдалося зв\'язатися із сервером. Спробуйте за хвилину або оплатіть у боті: «💳 Підписка».';

  function call(path, body) {
    return fetch(API + path, body ? {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    } : undefined).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (r.ok) return data;
        var err = new Error('HTTP ' + r.status);
        err.status = r.status; err.detail = data.detail;
        throw err;
      });
    });
  }

  /* Стан до оплати, щоб після LiqPay побачити саме нову оплату, а не попередню */
  function state(d) { return [d.plan, d.expires, d.paid].join('|'); }
  function before() { try { return sessionStorage.getItem(KEY + '-before'); } catch (e) { return null; } }
  function remember(d) { try { sessionStorage.setItem(KEY + '-before', state(d)); } catch (e) {} }

  function logout(text) {
    token = info = null; keep(null);
    show('account', false); show('login-box', true); message(text);
  }

  function failed(err) {
    if (err.status === 401) logout('Вхід застарів. Увійдіть через Telegram ще раз.');
    else message(OFFLINE);
  }

  /* ── Стан підписки ── */
  var BLOCKED = {
    already_paid: function () { return 'Цей тариф уже оплачено, і він продовжується автоматично. Платити ще раз не потрібно.'; },
    downgrade: function () { return 'У вас працює Team з автопродовженням. Перейти на Solo можна в боті: «💳 Підписка».'; },
    frozen: function () { return 'Підписку заморожено. Спершу розморозьте її в боті: «💳 Підписка».'; },
    free: function () { return 'У вас безстроковий доступ. Платити не потрібно.'; }
  };

  function render() {
    show('login-box', !info); show('account', !!info);
    if (!info) return;
    if (!info.known) {
      $('who').textContent = 'Ви ще не відкривали бота';
      $('state').textContent = 'Відкрийте його й натисніть «Старт»: перші 30 днів безкоштовні. Після цього поверніться сюди, якщо захочете оплатити.';
      show('buy', false); show('to-bot', true);
      return;
    }
    var p = plan(), blocked = info.blocked[p], text = '';
    $('who').textContent = info.name || 'Ви увійшли';
    if (info.active && blocked !== 'free') {
      text = info.paid ? 'Зараз діє ' + NAMES[info.plan] + ' до ' + info.expires + '. '
                       : 'Безкоштовний доступ діє до ' + info.expires + '. ';
      if (!blocked) text += 'Дні не згорять: оплачений місяць додасться до цієї дати.';
      if (!blocked && info.auto_renew) text += ' Старе автопродовження бот скасує сам.';
    }
    if (blocked) text += BLOCKED[blocked] ? BLOCKED[blocked]() : 'Цей тариф зараз можна оплатити лише в боті.';
    $('state').textContent = text;
    $('pay').textContent = 'Оплатити ' + NAMES[p] + ', ' + PRICES[p] + ' на місяць';
    show('buy', !blocked); show('to-bot', !!blocked && blocked !== 'already_paid' && blocked !== 'free');
  }

  function load() {
    return call('/api/site/status', { id_token: token }).then(function (data) { info = data; message(''); render(); });
  }

  /* ── Вхід ── */
  function ready() {
    if (clientId && window.Telegram && Telegram.Login) $('login').disabled = false;
  }
  function onLogin(result) {
    if (!result || result.error || !result.id_token) {
      message(result && result.error === 'popup_closed' ? 'Вікно входу закрито. Щоб оплатити, увійдіть через Telegram.'
                                                        : 'Не вдалося увійти через Telegram. Спробуйте ще раз або оплатіть у боті.');
      return;
    }
    token = result.id_token; keep(token); message('');
    load().catch(failed);
  }
  $('login').addEventListener('click', function () {
    message('');
    try { Telegram.Login.auth({ client_id: clientId, scope: ['profile'], lang: 'uk' }, onLogin); }
    catch (e) { message('Не вдалося відкрити вхід через Telegram. Спробуйте інший браузер або оплатіть у боті.'); }
  });
  $('logout').addEventListener('click', function () { logout(''); });

  /* ── Оплата ── */
  $('pay').addEventListener('click', function () {
    if (busy) return;
    busy = true; $('pay').disabled = true; message('');
    call('/api/site/pay', { id_token: token, plan: plan() }).then(function (f) {
      remember(info);
      var form = document.createElement('form');
      form.method = 'POST'; form.action = f.liqpay_url; form.acceptCharset = 'utf-8';
      ['data', 'signature'].forEach(function (k) {
        var i = document.createElement('input');
        i.type = 'hidden'; i.name = k; i.value = f[k]; form.appendChild(i);
      });
      document.body.appendChild(form);
      form.submit();
    }).catch(function (err) {
      busy = false; $('pay').disabled = false;
      if (err.status === 409) load().catch(failed); else failed(err);   /* уже оплачено: показати новий стан */
    });
  });
  /* «Назад» зі сторінки LiqPay: браузер може повернути сторінку з вимкненою кнопкою */
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    busy = false; $('pay').disabled = false;
    if (token) load().catch(failed);
  });

  /* ── Після LiqPay ── */
  function done() {
    $('title').textContent = 'Перевіряємо оплату';
    show('step-done', true); show('step-pay', false);
    $('done-title').textContent = 'Чекаємо підтвердження від LiqPay';
    $('done-text').textContent = 'Якщо оплата пройшла, бот надішле вам повідомлення в Telegram. Зазвичай це займає до хвилини.';
    $('again').addEventListener('click', function () { location.href = 'pay.html'; });
    if (!token) return;
    var tries = 0;
    function check() {
      call('/api/site/status', { id_token: token }).then(function (data) {
        if (!data.active || !data.paid || state(data) === before()) return later();
        $('title').textContent = 'Дякуємо!';
        $('done-title').textContent = 'Підписка ' + NAMES[data.plan] + ' діє до ' + data.expires;
        $('done-text').textContent = 'Можна повертатися до проєктів. Щомісячна оплата продовжуватиметься автоматично, скасувати її можна в боті: «💳 Підписка».';
        show('again', false);
      }).catch(function (err) { if (err.status !== 401) later(); });
    }
    function later() {
      if (++tries < 15) { setTimeout(check, 4000); return; }
      $('done-title').textContent = 'Підтвердження ще не надійшло';
      $('done-text').textContent = 'Якщо гроші списано, нічого не робіть: доступ відкриється сам. Якщо ні, спробуйте ще раз або напишіть @gannashykht.';
    }
    check();
  }

  document.querySelectorAll('input[name=plan]').forEach(function (r) { r.addEventListener('change', render); });

  if (query.get('done')) { done(); return; }
  call('/api/site/config').then(function (c) { clientId = c.client_id; ready(); }).catch(function () { message(OFFLINE); });
  var wait = 0, timer = setInterval(function () {
    ready();
    if (!$('login').disabled) clearInterval(timer);
    else if (++wait === 50) {
      clearInterval(timer);
      if (clientId) message('Вхід через Telegram не завантажився. Оновіть сторінку або оплатіть у боті: «💳 Підписка».');
    }
  }, 200);
  if (token) load().catch(failed);
})();
