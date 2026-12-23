/* Gumroad licence gate. One file, no dependencies, same in every app.
 *
 * Each app sets window.LICENCE before loading this file:
 *   window.LICENCE = {
 *     app: 'command-vault',             // short id, keeps each app's key separate
 *     name: 'Command Vault',            // shown on the key screen
 *     icon: 'icons/icon-192.png',       // shown on the key screen
 *     productId: 'PASTE_PRODUCT_ID',    // Gumroad product ID (not the permalink)
 *     buyUrl: 'https://yuvrajbhati6.gumroad.com/l/jkuaqc',
 *     verifyUrl: '',                    // optional: your Cloudflare Worker, only if Gumroad blocks browsers
 *     maxDevices: 5                     // 0 = no limit
 *   };
 *
 * First open: a key screen covers the app. The key is checked with Gumroad once,
 * then remembered on this device and the app works offline from then on.
 * Every 14 days, when online, it quietly checks again so a refunded sale locks.
 * A failed network never locks an app that was already unlocked.
 * The app's own data is never touched.
 */
(function () {
  'use strict';
  var C = window.LICENCE || {};
  var GUMROAD = 'https://api.gumroad.com/v2/licenses/verify';
  var STORE = 'gumroad-licence:' + (C.app || location.pathname);
  var RECHECK_MS = 14 * 24 * 60 * 60 * 1000;
  var WARN = 'Save your licence key somewhere safe. If you clear your browser or switch devices, you\'ll need it to open the app again.';

  function read() { try { return JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { return null; } }
  function write(v) { try { localStorage.setItem(STORE, JSON.stringify(v)); } catch (e) { /* private mode: asks again next time */ } }
  function clear() { try { localStorage.removeItem(STORE); } catch (e) {} }

  // Why a sale is not valid, or '' when it is.
  function problem(r) {
    if (!r || !r.success) return (r && r.message) || 'That key wasn\'t found for this app. Check it and try again.';
    var p = r.purchase || {};
    if (p.refunded) return 'This purchase was refunded, so the key no longer works.';
    if (p.chargebacked) return 'This purchase was charged back, so the key no longer works.';
    if (p.disputed && !p.dispute_won) return 'This purchase is under dispute, so the key is paused.';
    if (p.subscription_ended_at || p.subscription_cancelled_at || p.subscription_failed_at) return 'This subscription has ended.';
    return '';
  }

  function post(url, key, count) {
    var body = 'product_id=' + encodeURIComponent(C.productId || '') +
      '&license_key=' + encodeURIComponent(key) +
      '&increment_uses_count=' + (count ? 'true' : 'false');
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body })
      .then(function (res) { return res.json(); });
  }

  // Gumroad first; if the browser can't reach it (offline, or blocked), the Worker if one is set.
  function ask(key, count) {
    return post(GUMROAD, key, count).catch(function (err) {
      if (C.verifyUrl) return post(C.verifyUrl, key, count);
      throw err;
    });
  }

  // Check without counting, then count this device once.
  function unlock(key) {
    return ask(key, false).then(function (r) {
      var why = problem(r);
      if (why) throw new Error(why);
      if (C.maxDevices && (r.uses || 0) >= C.maxDevices) {
        throw new Error('This key is already in use on ' + r.uses + ' devices. Email the seller if this is a mistake.');
      }
      return ask(key, true).then(function (r2) {
        if (problem(r2)) throw new Error(problem(r2));
        write({ key: key, productId: C.productId, email: (r2.purchase || {}).email || '', checked: Date.now() });
        return r2;
      });
    });
  }

  function recheck(saved) {
    if (!navigator.onLine || Date.now() - (saved.checked || 0) < RECHECK_MS) return;
    ask(saved.key, false).then(function (r) {
      if (r && r.success === false && !/does not exist|disabled|expired/i.test(r.message || '')) return; // odd answer: leave it
      var why = problem(r);
      if (why) { clear(); show(why); }
      else { saved.checked = Date.now(); write(saved); }
    }).catch(function () { /* offline or blocked: stay unlocked */ });
  }

  var css = '' +
    '#lic-gate{position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;' +
    'padding:24px;background:#f2f2f7;color:#111;font:16px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;' +
    '-webkit-text-size-adjust:100%}' +
    '#lic-gate .lic-card{width:100%;max-width:380px;background:#fff;border-radius:20px;padding:28px 22px;box-shadow:0 10px 30px rgba(0,0,0,.08);text-align:center}' +
    '#lic-gate img{width:72px;height:72px;border-radius:16px;margin:0 auto 12px;display:block}' +
    '#lic-gate h1{font-size:22px;margin:0 0 6px}' +
    '#lic-gate p{margin:0 0 18px;color:#555;font-size:15px}' +
    '#lic-gate input{width:100%;box-sizing:border-box;font:16px ui-monospace,Menlo,monospace;padding:13px 12px;border:1px solid #ccc;border-radius:12px;background:#fff;color:#111;text-align:center;text-transform:uppercase}' +
    '#lic-gate button{width:100%;margin-top:12px;padding:13px;border:0;border-radius:12px;background:#007aff;color:#fff;font-size:17px;font-weight:600;cursor:pointer}' +
    '#lic-gate button[disabled]{opacity:.6}' +
    '#lic-gate .lic-err{color:#d70015;font-size:14px;margin:12px 0 0;min-height:1em}' +
    '#lic-gate .lic-buy{display:inline-block;margin-top:18px;color:#007aff;text-decoration:none;font-weight:600}' +
    '#lic-gate .lic-help{margin-top:14px;font-size:13px;color:#777}' +
    '#lic-gate .lic-warn{margin:0 0 16px;padding:10px 12px;border-radius:12px;background:#fff4e5;color:#8a4b00;font-size:14px;text-align:left}' +
    '#lic-gate .lic-keybox{font:15px ui-monospace,Menlo,monospace;padding:12px;border-radius:12px;background:#f2f2f7;word-break:break-all;-webkit-user-select:all;user-select:all}' +
    '#lic-gate .lic-copy{background:#e5e5ea;color:#111}' +
    '@media (prefers-color-scheme:dark){#lic-gate{background:#000;color:#f2f2f7}#lic-gate .lic-card{background:#1c1c1e;box-shadow:none}' +
    '#lic-gate p,#lic-gate .lic-help{color:#aaa}#lic-gate input{background:#2c2c2e;border-color:#3a3a3c;color:#fff}#lic-gate .lic-buy{color:#0a84ff}' +
    '#lic-gate .lic-warn{background:#3a2a10;color:#ffd08a}#lic-gate .lic-keybox{background:#2c2c2e}#lic-gate .lic-copy{background:#3a3a3c;color:#fff}}';

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function show(message) {
    if (document.getElementById('lic-gate')) return;
    if (!document.body) { document.addEventListener('DOMContentLoaded', function () { show(message); }); return; }
    var style = document.createElement('style');
    style.id = 'lic-style'; style.textContent = css;
    document.head.appendChild(style);
    var g = document.createElement('div');
    g.id = 'lic-gate'; g.setAttribute('role', 'dialog'); g.setAttribute('aria-modal', 'true');
    g.innerHTML = '<form class="lic-card" novalidate>' +
      (C.icon ? '<img src="' + esc(C.icon) + '" alt="">' : '') +
      '<h1>' + esc(C.name || document.title) + '</h1>' +
      '<p>Enter the licence key from your Gumroad receipt. You only do this once on this device.</p>' +
      '<div class="lic-warn">' + esc(WARN) + '</div>' +
      '<input id="lic-key" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX" aria-label="Licence key">' +
      '<button type="submit">Unlock</button>' +
      '<div class="lic-err" role="alert">' + esc(message || '') + '</div>' +
      (C.buyUrl ? '<a class="lic-buy" href="' + esc(C.buyUrl) + '" target="_blank" rel="noopener">Buy on Gumroad</a>' : '') +
      '<div class="lic-help">Lost your key? It\'s in your Gumroad receipt email and in your Gumroad Library.</div>' +
      '</form>';
    document.body.appendChild(g);
    document.documentElement.style.overflow = 'hidden';
    var form = g.querySelector('form'), input = g.querySelector('#lic-key'),
      btn = g.querySelector('button'), err = g.querySelector('.lic-err');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var key = input.value.replace(/\s+/g, '').toUpperCase();
      if (!key) { err.textContent = 'Paste your licence key first.'; return; }
      if (!navigator.onLine) { err.textContent = 'You\'re offline. Connect to the internet once to unlock.'; return; }
      btn.disabled = true; btn.textContent = 'Checking…'; err.textContent = '';
      unlock(key).then(function () {
        form.innerHTML = (C.icon ? '<img src="' + esc(C.icon) + '" alt="">' : '') +
          '<h1>Unlocked</h1>' +
          '<div class="lic-warn">' + esc(WARN) + '</div>' +
          '<div class="lic-keybox" id="lic-saved-key">' + esc(key) + '</div>' +
          '<button type="button" class="lic-copy">Copy key</button>' +
          '<button type="button" class="lic-done">I\'ve saved it, open the app</button>';
        form.querySelector('.lic-copy').addEventListener('click', function () {
          var b = this;
          function done() { b.textContent = 'Copied'; }
          try { navigator.clipboard.writeText(key).then(done, function () {}); } catch (x) {}
        });
        form.querySelector('.lic-done').addEventListener('click', function () {
          g.parentNode.removeChild(g); style.parentNode.removeChild(style);
          document.documentElement.style.overflow = '';
          try { window.dispatchEvent(new Event('licence-unlocked')); } catch (x) {}
        });
      }).catch(function (x) {
        btn.disabled = false; btn.textContent = 'Unlock';
        err.textContent = (x && x.message && !/fetch|network|load failed/i.test(x.message)) ? x.message :
          'Couldn\'t reach Gumroad. Check your internet and try again.';
      });
    });
    setTimeout(function () { try { input.focus(); } catch (x) {} }, 50);
  }

  var saved = read();
  if (saved && saved.key && saved.productId === C.productId) { recheck(saved); }
  else { if (saved) clear(); show(''); }

  window.LicenceGate = { reset: function () { clear(); location.reload(); }, _problem: problem };
})();
