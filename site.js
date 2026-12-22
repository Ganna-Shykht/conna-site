/* CONNA: мітка реклами в посиланні на бота, віконце згоди, піксель Meta (лише після згоди) */
(function () {
  var PIXEL = '27556493217279733';
  var KEY = 'conna-consent';
  var BOT = 'https://t.me/conna_supervision_bot';

  function get(store, k) { try { return window[store].getItem(k); } catch (e) { return null; } }
  function put(store, k, v) { try { window[store].setItem(k, v); } catch (e) {} }

  /* ?utm_campaign=... / ?utm_source=... або перехід із Facebook → t.me/бот?start=src_мітка,
     бот показує її адміну в рядку «Звідки» */
  var q = new URLSearchParams(location.search);
  var tag = (q.get('utm_campaign') || q.get('utm_source') || (q.has('fbclid') ? 'facebook' : ''))
    .replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 40);
  if (tag) put('sessionStorage', 'conna-src', tag);
  else tag = get('sessionStorage', 'conna-src') || '';

  var links = document.querySelectorAll('a[href="' + BOT + '"]');
  links.forEach(function (a) {
    if (tag) a.href = BOT + '?start=src_' + tag;
    a.addEventListener('click', function () { if (allowed && window.fbq) fbq('track', 'Lead'); });
  });

  var allowed = false;
  function pixelOn() {
    allowed = true;
    if (window.fbq) { fbq('consent', 'grant'); return; }
    !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
    n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
    n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
    t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
    document,'script','https://connect.facebook.net/en_US/fbevents.js');
    fbq('set', 'autoConfig', false, PIXEL); /* без автоматичного збору кнопок і тексту сторінки */
    fbq('init', PIXEL);
    fbq('track', 'PageView');
  }
  function pixelOff() {
    allowed = false;
    if (window.fbq) fbq('consent', 'revoke');
    ['_fbp', '_fbc'].forEach(function (c) {
      ['', ';domain=.' + location.hostname, ';domain=.conna.space'].forEach(function (d) {
        document.cookie = c + '=;path=/;max-age=0' + d;
      });
    });
  }

  function ask() {
    if (document.querySelector('.consent')) return;
    var box = document.createElement('div');
    box.className = 'consent';
    box.setAttribute('role', 'region');
    box.setAttribute('aria-label', 'Згода на cookie');
    box.innerHTML = '<p>Можна рахувати відвідування через піксель Facebook? Так я бачу, яка реклама працює. ' +
      'Сайт працює і без цього. <a href="privacy.html#cookie">Докладніше</a></p>' +
      '<div><button type="button" class="btn ghost sm" data-v="no">Ні, дякую</button>' +
      '<button type="button" class="btn sm" data-v="yes">Погоджуюсь</button></div>';
    box.addEventListener('click', function (e) {
      var v = e.target.getAttribute('data-v');
      if (!v) return;
      put('localStorage', KEY, v);
      box.remove();
      if (v === 'yes') pixelOn(); else pixelOff();
    });
    document.body.appendChild(box);
  }

  var again = document.getElementById('consent-again');
  if (again) again.addEventListener('click', ask);

  var choice = get('localStorage', KEY);
  if (choice === 'yes') pixelOn();
  else if (choice !== 'no') ask();
})();
