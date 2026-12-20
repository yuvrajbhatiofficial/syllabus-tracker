/* ======================================================================
   CONFIG: your branding. Change these, then see README.md.
   ====================================================================== */
var CONFIG = {
  appName: 'Syllabus Tracker',        // shown in the app
  tagline: 'Tick off your syllabus. Know what is left before the exam.',
  supportUrl: '',                     // optional, e.g. 'https://yourname.gumroad.com' (shown in Settings)
  supportLabel: 'Get help',
  storageKey: 'syllabus_v1'           // change only if you run two copies on one website (also change it in index.html)
};

(function () {
  'use strict';
  var C = window.STCore;
  var html = document.documentElement;
  var view = document.getElementById('view');
  var scroller = document.getElementById('scroll');

  // ---------------------------------------------------------------- small helpers
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function safeUrl(u) { return /^https:\/\//.test(String(u || '')) ? String(u) : ''; }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }
  function pct(x) { return Math.round(x * 100) + '%'; }
  function closest(el, sel) {
    while (el && el !== document) { if (el.matches && el.matches(sel)) return el; el = el.parentNode; }
    return null;
  }
  function today() { return C.todayDay(new Date()); }

  var I = {
    today: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    book: '<svg class="ic" viewBox="0 0 24 24"><path d="M5 4.5h10.5A2.5 2.5 0 0 1 18 7v12.5H7.5A2.5 2.5 0 0 1 5 17z"/><path d="M5 17a2.5 2.5 0 0 1 2.5-2.5H18"/></svg>',
    gear: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M21.2 12h-2.4M5.2 12H2.8M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7M18.5 18.5l-1.7-1.7M7.2 7.2L5.5 5.5"/></svg>',
    plus: '<svg class="ic" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    chev: '<svg class="ic sm chev" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
    down: '<svg class="ic sm chev" viewBox="0 0 24 24"><path d="M5 9l7 7 7-7"/></svg>',
    more: '<svg class="ic" viewBox="0 0 24 24"><circle cx="6" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="18" cy="12" r="1.3" fill="currentColor"/></svg>',
    check: '<svg class="ic" viewBox="0 0 24 24"><path d="M5 12.5l4 4 10-10"/></svg>',
    cal: '<svg class="ic" viewBox="0 0 24 24"><rect x="4" y="5.5" width="16" height="14" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></svg>',
    flame: '<svg class="ic" viewBox="0 0 24 24"><path d="M12 21c-3.6 0-6-2.4-6-5.6 0-3.4 2.6-5 3.6-8.4 2.4 1.4 3 3.6 3 5 1-.6 1.8-1.8 2-3 1.8 1.6 3.4 3.9 3.4 6.4 0 3.2-2.4 5.6-6 5.6z"/></svg>',
    up: '<svg class="ic sm" viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
    x: '<svg class="ic sm" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>'
  };

  // ---------------------------------------------------------------- storage
  var data;
  var saveFailed = false;
  function load() {
    var raw = null;
    try { raw = localStorage.getItem(CONFIG.storageKey); } catch (e) { /* private mode */ }
    if (!raw) { data = C.emptyData(); return; }
    try { data = C.cleanData(JSON.parse(raw)); }
    catch (e) {
      // Keep the unreadable copy aside instead of losing it.
      try { localStorage.setItem(CONFIG.storageKey + '_broken_' + Date.now(), raw); } catch (e2) { /* ignore */ }
      data = C.emptyData();
    }
  }
  function save() {
    try {
      C.pruneLog(data.log, today());
      localStorage.setItem(CONFIG.storageKey, JSON.stringify(data));
      saveFailed = false;
    } catch (e) {
      if (!saveFailed) toast('Couldn\u2019t save on this device. Back up from Settings.');
      saveFailed = true;
    }
  }
  function settings() { return data.settings; }
  function rounds() { return C.roundsOf(data.settings); }
  function subjectById(id) {
    for (var i = 0; i < data.subjects.length; i++) if (data.subjects[i].id === id) return data.subjects[i];
    return null;
  }
  function findTopic(tid) {
    for (var i = 0; i < data.subjects.length; i++) {
      var s = data.subjects[i];
      for (var j = 0; j < s.units.length; j++) {
        var u = s.units[j];
        for (var k = 0; k < u.topics.length; k++) if (u.topics[k].id === tid) return { s: s, u: u, t: u.topics[k], i: k };
      }
    }
    return null;
  }
  function findUnit(s, uid) {
    for (var j = 0; j < s.units.length; j++) if (s.units[j].id === uid) return s.units[j];
    return null;
  }
  function paceOf(s) { return C.pace(s, data.settings, today(), C.doneOn(data.log, today(), s.id)); }

  // ---------------------------------------------------------------- theme and layout
  function applyTheme() {
    var t = data.settings.theme;
    if (t === 'auto') t = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    html.setAttribute('data-theme', t);
    $('themeColor').setAttribute('content', t === 'dark' ? '#000000' : '#f2f2f7');
  }
  if (window.matchMedia) {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var onScheme = function () { if (data && data.settings.theme === 'auto') applyTheme(); };
    if (mq.addEventListener) mq.addEventListener('change', onScheme); else if (mq.addListener) mq.addListener(onScheme);
  }
  // iOS 15 standalone apps report 100vh wrongly when the keyboard comes and goes.
  function fixHeight() { html.style.setProperty('--appH', window.innerHeight + 'px'); }
  window.addEventListener('resize', fixHeight);
  fixHeight();

  // ---------------------------------------------------------------- toast
  var toastFn = null;
  function toast(msg, btnLabel, fn) {
    var t = $('toast'), b = $('toastBtn');
    $('toastMsg').textContent = msg;
    toastFn = fn || null;
    b.textContent = btnLabel || '';
    b.className = btnLabel ? '' : 'hide';
    t.style.display = 'flex';
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { t.style.display = 'none'; toastFn = null; }, btnLabel ? 5000 : 3200);
  }
  $('toastBtn').addEventListener('click', function () {
    var fn = toastFn; toastFn = null; $('toast').style.display = 'none';
    if (fn) fn();
  });

  // ---------------------------------------------------------------- drawing bits
  function ring(frac, color, size, stroke, label, labelSize) {
    size = size || 44; stroke = stroke || 5;
    var r = (size - stroke) / 2, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, frac || 0));
    var dash = (c * f).toFixed(2) + ' ' + c.toFixed(2);
    return '<svg class="ring" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" aria-hidden="true">' +
      '<circle class="bg" cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke-width="' + stroke + '"/>' +
      (f > 0 ? '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="' + esc(color) + '" stroke-width="' + stroke +
        '" stroke-linecap="round" stroke-dasharray="' + dash + '" transform="rotate(-90 ' + size / 2 + ' ' + size / 2 + ')"/>' : '') +
      (label ? '<text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" font-size="' + (labelSize || 13) + '">' + esc(label) + '</text>' : '') +
      '</svg>';
  }
  function daysWord(n) {
    if (n === 0) return 'today';
    if (n === 1) return 'tomorrow';
    if (n < 0) return plural(-n, 'day') + ' ago';
    return 'in ' + plural(n, 'day');
  }
  // One line that says where a subject stands.
  function statusLine(s, p) {
    switch (p.status) {
      case 'empty': return 'No topics yet';
      case 'nodate': return 'No exam date \u00b7 ' + pct(p.stats.pct) + ' done';
      case 'done': return p.exam === null ? 'Everything ticked' : 'Everything ticked \u00b7 exam ' + daysWord(p.daysLeft);
      case 'past': return 'Exam was on ' + C.fmtDayShort(p.exam);
      case 'today': return 'Exam today \u00b7 ' + plural(p.remaining, 'topic') + ' left';
      default: return 'Exam ' + daysWord(p.daysLeft) + ' \u00b7 ' + p.perDay + ' a day';
    }
  }
  function roundBars(st, color) {
    var out = '<div class="bars">';
    for (var r = 0; r < st.rounds; r++) {
      var f = st.topics ? st.byRound[r] / st.topics : 0;
      out += '<div class="barRow"><span>' + C.ROUND_NAMES[r] + '</span><div class="bar"><i style="width:' + (f * 100).toFixed(1) + '%;background:' + esc(color) + ';opacity:' + (1 - r * 0.25) + '"></i></div><span class="val num">' + st.byRound[r] + '/' + st.topics + '</span></div>';
    }
    return out + '</div>';
  }
  function dots(t, color) {
    var R = rounds(), out = '<div class="dots">';
    for (var r = 0; r < R; r++) {
      var on = !!t.d[r];
      out += '<button type="button" class="rd' + (on ? ' on' : '') + '" data-act="tick" data-t="' + t.id + '" data-r="' + r + '"' +
        (on ? ' style="background:' + esc(color) + ';opacity:' + (1 - r * 0.18) + '"' : '') +
        ' aria-pressed="' + on + '" aria-label="' + esc(C.ROUND_NAMES[r]) + '">' + C.ROUND_SHORT[r] + '</button>';
    }
    return out + '</div>';
  }

  // ---------------------------------------------------------------- navigation
  var route = { tab: 'today', subject: null };
  var collapsed = {};
  var TABS = [['today', 'Today', I.today], ['subjects', 'Subjects', I.book], ['settings', 'Settings', I.gear]];
  function navHtml(cls) {
    return TABS.map(function (t) {
      var on = route.tab === t[0];
      return '<button type="button" class="' + cls + (on ? ' on' : '') + '" data-tab="' + t[0] + '">' + t[2] + '<span>' + t[1] + '</span></button>';
    }).join('');
  }
  function go(tab, subjectId) {
    route.tab = tab; route.subject = subjectId || null;
    render();
    scroller.scrollTop = 0;
    onScroll();
  }
  function onScroll() { $('bar').classList.toggle('scrolled', scroller.scrollTop > 30); }
  scroller.addEventListener('scroll', onScroll);
  $('tabs').addEventListener('click', function (e) { var b = closest(e.target, '[data-tab]'); if (b) go(b.getAttribute('data-tab')); });
  $('sideNav').addEventListener('click', function (e) { var b = closest(e.target, '[data-tab]'); if (b) go(b.getAttribute('data-tab')); });
  $('backBtn').addEventListener('click', function () { go(route.from || 'subjects'); });

  function setBar(title, rightHtml, back) {
    $('barTitle').textContent = title;
    $('barRight').innerHTML = rightHtml || '';
    $('backBtn').classList.toggle('hide', !back);
    if (back) $('backLabel').textContent = back;
  }

  function render() {
    $('tabs').innerHTML = navHtml('');
    $('sideNav').innerHTML = navHtml('sItem');
    var s = route.subject ? subjectById(route.subject) : null;
    if (route.subject && !s) route.subject = null;
    if (s) renderSubject(s);
    else if (route.tab === 'subjects') renderSubjects();
    else if (route.tab === 'settings') renderSettings();
    else renderToday();
  }

  // ---------------------------------------------------------------- Today
  // The next topics to study for one subject: first reads in order, then revision 1, then revision 2.
  function nextTopics(s, n) {
    var R = rounds(), out = [];
    for (var r = 0; r < R && out.length < n; r++) {
      s.units.forEach(function (u) {
        u.topics.forEach(function (t) {
          if (out.length < n && !t.d[r] && C.nextRound(t, R) === r) out.push({ t: t, u: u, r: r });
        });
      });
    }
    return out;
  }
  function renderToday() {
    setBar('Today', '<button class="bbtn" type="button" data-act="newSubject" aria-label="Add subject">' + I.plus + '</button>');
    var T = today(), out = '<h1 class="large">Today</h1><p class="sub">' + C.fmtDay(T, true) + '</p>';
    if (!data.subjects.length) {
      out += '<div class="hero center"><div class="doneIc" style="background:var(--blueSoft);color:var(--blue)">' + I.book + '</div>' +
        '<div class="big" style="font-size:20px;font-weight:700">Add your first subject</div>' +
        '<p class="muted">Put in the chapters, set the exam date, and this screen tells you how much to cover each day.</p>' +
        '<div class="btns two"><button class="btn primary" type="button" data-act="newSubject">Add a subject</button><button class="btn" type="button" data-act="samples">Try a sample</button></div></div>';
      view.innerHTML = out; return;
    }
    var plans = [], doneToday = 0, target = 0, soon = [], other = [];
    data.subjects.forEach(function (s) {
      var p = paceOf(s);
      if (p.status === 'plan' || p.status === 'tight') {
        plans.push({ s: s, p: p });
        if (!(p.restToday && !p.tight)) { target += p.perDay; doneToday += Math.min(p.doneToday, p.perDay); }
      } else if (p.status === 'today') plans.push({ s: s, p: p });
      else other.push({ s: s, p: p });
      if (p.exam !== null && p.daysLeft >= 0 && p.daysLeft <= 7) soon.push({ s: s, p: p });
    });
    plans.sort(function (a, b) { return a.p.exam - b.p.exam; });
    var allDone = C.doneOn(data.log, T);
    var str = C.streak(data.log, T);
    // hero
    var heroLabel, heroSub;
    if (!plans.length) { heroLabel = allDone ? plural(allDone, 'tick') + ' today' : 'Nothing planned'; heroSub = 'Set an exam date on a subject to get a daily target.'; }
    else if (target === 0) { heroLabel = 'Rest day'; heroSub = 'No target today. Tick anything you study and it still counts.'; }
    else if (doneToday >= target) { heroLabel = 'Today\u2019s target done'; heroSub = 'You covered ' + plural(allDone, 'topic') + '. Anything more is a head start.'; }
    else { heroLabel = doneToday + ' of ' + target + ' done'; heroSub = plural(target - doneToday, 'topic') + ' left for today across ' + plural(plans.filter(function (x) { return x.p.todayLeft > 0; }).length, 'subject') + '.'; }
    out += '<div class="hero"><div class="heroRow">' + ring(target ? doneToday / target : (allDone ? 1 : 0), 'var(--blue)', 78, 8, target ? pct(Math.min(1, doneToday / target)) : '', 17) +
      '<div class="grow"><div class="big">' + esc(heroLabel) + '</div><div class="t2 muted">' + esc(heroSub) + '</div></div></div></div>';
    soon.sort(function (a, b) { return a.p.exam - b.p.exam; });
    soon.forEach(function (x) {
      out += '<div class="banner examSoon">' + I.cal + '<div class="grow"><b>' + esc(x.s.name) + ' exam ' + daysWord(x.p.daysLeft) + '</b>' +
        C.fmtDay(x.p.exam, true) + (x.s.time ? ', ' + esc(x.s.time) : '') + ' \u00b7 ' + (x.p.remaining ? plural(x.p.remaining, 'topic') + ' left' : 'all ticked') + '</div></div>';
    });
    var next = null;
    data.subjects.forEach(function (s) { var p = paceOf(s); if (p.exam !== null && p.daysLeft >= 0 && (!next || p.exam < next.p.exam)) next = { s: s, p: p }; });
    var totalDone = 0, totalAll = 0;
    data.subjects.forEach(function (s) { var st = C.subjectStats(s, rounds()); totalDone += st.done; totalAll += st.total; });
    out += '<div class="tiles">' +
      '<div class="tile"><div class="lb">Next exam</div><div class="v" style="font-size:20px">' + (next ? (next.p.daysLeft === 0 ? 'Today' : plural(next.p.daysLeft, 'day')) : '\u2013') + '</div><div class="d trunc">' + (next ? esc(next.s.name) : 'No dates set') + '</div></div>' +
      '<div class="tile"><div class="lb">Streak</div><div class="v" style="font-size:20px">' + plural(str, 'day') + '</div><div class="d">days with a tick</div></div>' +
      '<div class="tile"><div class="lb">Syllabus done</div><div class="v" style="font-size:20px">' + (totalAll ? pct(totalDone / totalAll) : '\u2013') + '</div><div class="d">all rounds</div></div>' +
      '<div class="tile"><div class="lb">Ticked today</div><div class="v" style="font-size:20px">' + allDone + '</div><div class="d">topics and revisions</div></div>' +
      '</div>';
    if (plans.length) {
      out += '<h2 class="sec">Today\u2019s plan</h2><div class="group">';
      plans.forEach(function (x) {
        var p = x.p, s = x.s, right, sub;
        if (p.status === 'today') { sub = 'Exam today. ' + plural(p.remaining, 'topic') + ' still open.'; right = '<span class="tag late">Exam today</span>'; }
        else if (p.restToday && !p.tight) { sub = 'Rest day \u00b7 exam ' + daysWord(p.daysLeft); right = '<span class="tag">Rest</span>'; }
        else {
          sub = p.perDay + ' today (' + (p.perDayFirst ? p.perDayFirst + ' new' : '') + (p.perDayFirst && p.perDayRev ? ', ' : '') + (p.perDayRev ? p.perDayRev + ' revision' : '') + ') \u00b7 exam ' + daysWord(p.daysLeft);
          right = p.todayMet ? '<span class="tag good">Done</span>' : '<span class="val num">' + Math.min(p.doneToday, p.perDay) + '/' + p.perDay + '</span>';
        }
        var f = p.perDay ? Math.min(1, p.doneToday / p.perDay) : 0;
        out += '<div class="cell tap" data-act="open" data-s="' + s.id + '"><span class="dot" style="background:' + esc(s.color) + '"></span><div class="grow"><div class="t trunc">' + esc(s.name) +
          (p.tight ? ' <span class="tag late">Tight</span>' : '') + '</div><div class="t2">' + esc(sub) + '</div>' +
          (p.status === 'plan' || p.status === 'tight' ? '<div class="mini"><i style="width:' + (f * 100).toFixed(1) + '%;background:' + esc(s.color) + '"></i></div>' : '') +
          '</div>' + right + I.chev + '</div>';
      });
      out += '</div>';
      // up next
      var picks = [];
      plans.forEach(function (x) {
        var want = x.p.status === 'today' ? 3 : (x.p.restToday && !x.p.tight ? 0 : x.p.todayLeft);
        nextTopics(x.s, Math.min(want, 8)).forEach(function (n) { n.s = x.s; picks.push(n); });
      });
      if (picks.length) {
        out += '<h2 class="sec">Up next</h2><div class="group">';
        picks.slice(0, 12).forEach(function (n) {
          out += '<div class="cell topic"><button type="button" class="chk" data-act="tick" data-t="' + n.t.id + '" data-r="' + n.r + '" aria-label="Tick ' + esc(n.t.name) + '">' + I.check + '</button>' +
            '<div class="grow"><div class="t">' + esc(n.t.name) + '</div><div class="t2 trunc"><span style="color:' + esc(n.s.color) + '">\u25CF</span> ' + esc(n.s.name) + ' \u00b7 ' + esc(n.u.name) + ' \u00b7 ' + C.ROUND_NAMES[n.r] + '</div></div></div>';
        });
        out += '</div>';
        if (picks.length > 12) out += '<p class="tiny" style="margin:0 4px">' + (picks.length - 12) + ' more in your subjects.</p>';
      }
    }
    var nodate = other.filter(function (x) { return x.p.status === 'nodate' || x.p.status === 'empty'; });
    if (nodate.length) {
      out += '<h2 class="sec">Needs an exam date</h2><div class="group">';
      nodate.forEach(function (x) {
        out += '<div class="cell tap" data-act="editSubject" data-s="' + x.s.id + '"><span class="dot" style="background:' + esc(x.s.color) + '"></span><div class="grow"><div class="t trunc">' + esc(x.s.name) + '</div><div class="t2">' + (x.p.status === 'empty' ? 'Add topics and an exam date' : 'Set a date to get a daily target') + '</div></div>' + I.chev + '</div>';
      });
      out += '</div>';
    }
    view.innerHTML = out;
  }

  // ---------------------------------------------------------------- Subjects
  function renderSubjects() {
    setBar('Subjects', '<button class="bbtn" type="button" data-act="newSubject" aria-label="Add subject">' + I.plus + '</button>');
    var out = '<h1 class="large">Subjects</h1><p class="sub">' + (data.subjects.length ? plural(data.subjects.length, 'subject') + ', nearest exam first' : 'Nothing here yet') + '</p>';
    var list = data.subjects.map(function (s) { return { s: s, p: paceOf(s) }; });
    var order = function (x) { return x.p.status === 'past' ? 9e9 + (x.p.exam || 0) : (x.p.exam === null ? 8e9 : x.p.exam); };
    list.sort(function (a, b) { return order(a) - order(b); });
    if (list.length) {
      out += '<div class="group">';
      list.forEach(function (x) {
        out += '<div class="cell tap" data-act="open" data-s="' + x.s.id + '">' + ring(x.p.stats.pct, x.s.color, 42, 4.5) +
          '<div class="grow"><div class="t trunc">' + esc(x.s.name) + '</div><div class="t2 trunc">' + esc(statusLine(x.s, x.p)) + '</div></div>' +
          '<span class="val num">' + pct(x.p.stats.pct) + '</span>' + I.chev + '</div>';
      });
      out += '</div>';
    }
    out += '<div class="btns two"><button class="btn" type="button" data-act="newSubject">' + I.plus + ' Add subject</button><button class="btn" type="button" data-act="samples">Add a sample</button></div>';
    view.innerHTML = out;
  }

  // ---------------------------------------------------------------- Subject
  function renderSubject(s) {
    route.from = route.tab === 'today' ? 'today' : 'subjects';
    setBar(s.name, '<button class="bbtn" type="button" data-act="editSubject" data-s="' + s.id + '">Edit</button>', route.from === 'today' ? 'Today' : 'Subjects');
    var p = paceOf(s), st = p.stats, R = rounds();
    var out = '<h1 class="large">' + esc(s.name) + '</h1><p class="sub">' +
      (p.exam !== null ? 'Exam ' + C.fmtDay(p.exam, true) + (s.time ? ', ' + esc(s.time) : '') + ' \u00b7 ' + daysWord(p.daysLeft) : 'No exam date yet') + '</p>';
    out += '<div class="hero"><div class="heroRow">' + ring(st.pct, s.color, 84, 9, pct(st.pct), 18) + '<div class="grow"><div class="big">' +
      (st.topics ? plural(st.byRound[0], 'topic') + ' of ' + st.topics + ' read' : 'No topics yet') + '</div><div class="t2 muted">' +
      (st.topics ? (st.done + ' of ' + st.total + ' ticks across ' + plural(R, 'round')) : 'Paste your syllabus or add a unit.') + '</div></div></div>';
    if (st.topics) out += roundBars(st, s.color);
    var line = '';
    switch (p.status) {
      case 'plan': case 'tight':
        line = (p.restToday && !p.tight ? 'Today is a rest day. ' : '') + 'Do <b>' + plural(p.perDay, 'topic') + ' a day</b>' +
          (p.perDayFirst && p.perDayRev ? ' (' + p.perDayFirst + ' new, ' + p.perDayRev + ' revision)' : (p.perDayRev && !p.perDayFirst ? ' of revision' : '')) +
          ' to finish by <b>' + C.fmtDayShort(p.finishBy) + '</b>. ' +
          (p.tight ? 'That uses every day left, with no spare day before the exam.' : plural(p.studyDays, 'study day') + ' left' + (settings().buffer ? ', keeping ' + plural(settings().buffer, 'spare day') + ' before the exam.' : '.')) +
          (p.restToday && !p.tight ? '' : (p.todayMet ? ' Today\u2019s share is done.' : ' ' + p.todayLeft + ' more today.'));
        break;
      case 'today': line = 'The exam is today. ' + plural(p.remaining, 'tick') + ' still open. Go through your notes for the units below.'; break;
      case 'past': line = 'The exam date has passed. Set a new date in Edit if there\u2019s another exam.'; break;
      case 'done': line = 'Every topic is ticked for every round.'; break;
      case 'nodate': line = 'Set an exam date in <b>Edit</b> to see how much to do each day.'; break;
      default: line = '';
    }
    if (line) out += '<div class="pace">' + line + '</div>';
    out += '</div>';
    out += '<div class="btns two" style="margin:0 0 14px"><button class="btn" type="button" data-act="paste" data-s="' + s.id + '">Paste syllabus</button><button class="btn" type="button" data-act="newUnit" data-s="' + s.id + '">' + I.plus + ' Add unit</button></div>';
    if (st.topics) out += '<p class="tiny" style="margin:0 4px 10px">Tap a topic to tick the next round. Tap ' + C.ROUND_SHORT.slice(0, R).join(', ') + ' to tick or untick ' + (R === 1 ? 'it' : 'one round') + '.</p>';
    s.units.forEach(function (u) {
      var us = C.unitStats(u, R), shut = !!collapsed[u.id];
      out += '<div class="group"><div class="uHead' + (shut ? ' shut' : '') + '" data-act="toggleUnit" data-u="' + u.id + '">' + I.down +
        '<div class="grow"><b>' + esc(u.name) + '</b><div class="t2">' + us.byRound[0] + '/' + us.topics + ' read' + (R > 1 ? ' \u00b7 ' + pct(us.pct) + ' with revisions' : '') + '</div>' +
        '<div class="uBar"><i style="width:' + (us.pct * 100).toFixed(1) + '%;background:' + esc(s.color) + '"></i></div></div>' +
        '<button type="button" class="more" data-act="editUnit" data-s="' + s.id + '" data-u="' + u.id + '" aria-label="Edit unit">' + I.more + '</button></div>';
      if (!shut) {
        if (!u.topics.length) out += '<p class="empty">No topics. Tap \u2026 to add some.</p>';
        u.topics.forEach(function (t) {
          var fin = C.nextRound(t, R) < 0;
          out += '<div class="cell topic tap' + (fin ? ' fin' : '') + '" data-act="tickNext" data-t="' + t.id + '"><div class="grow"><div class="t">' + esc(t.name) + '</div></div>' + dots(t, s.color) + '</div>';
        });
      }
      out += '</div>';
    });
    view.innerHTML = out;
  }

  // ---------------------------------------------------------------- ticking
  function tick(tid, r, on) {
    var f = findTopic(tid);
    if (!f) return;
    var T = today(), R = rounds();
    if (r === null) { r = C.nextRound(f.t, R); if (r < 0) { toast('All rounds done. Tap a circle to untick.'); return; } }
    if (on === undefined) on = !f.t.d[r];
    var before = f.t.d.slice();
    var delta = C.setRound(f.t, r, on, T);
    C.logAdd(data.log, T, f.s.id, delta);
    save();
    var y = scroller.scrollTop; render(); scroller.scrollTop = y;
    var p = paceOf(f.s);
    var msg = (on ? 'Ticked: ' : 'Unticked: ') + f.t.name + ' \u00b7 ' + C.ROUND_NAMES[r];
    if (on && p.perDay && p.todayMet && p.doneToday === p.perDay) msg = f.s.name + ': today\u2019s target done';
    if (on && p.status === 'done') msg = f.s.name + ': every topic ticked';
    toast(msg, 'Undo', function () {
      var g = findTopic(tid); if (!g) return;
      var T2 = today();
      // put the round back exactly as it was, and fix today's count
      var now = g.t.d[r], was = before[r];
      if (now === T2 && was !== T2) C.logAdd(data.log, T2, g.s.id, -1);
      if (was === T2 && now !== T2) C.logAdd(data.log, T2, g.s.id, 1);
      g.t.d[r] = was;
      save();
      var y2 = scroller.scrollTop; render(); scroller.scrollTop = y2;
    });
  }

  // ---------------------------------------------------------------- sheets
  var sheetSave = null;
  function openSheet(title, body, saveLabel, onSave) {
    $('sheetTitle').textContent = title;
    $('sheetBody').innerHTML = body;
    $('sheetRight').innerHTML = saveLabel ? '<button class="bbtn" type="button" id="sheetSave" style="font-weight:600">' + esc(saveLabel) + '</button>' : '';
    $('sheetClose').textContent = saveLabel ? 'Cancel' : 'Close';
    sheetSave = onSave || null;
    $('sheetWrap').classList.add('open');
    $('sheetBody').scrollTop = 0;
  }
  function closeSheet() { $('sheetWrap').classList.remove('open'); $('sheetBody').innerHTML = ''; sheetSave = null; }
  $('sheetClose').addEventListener('click', closeSheet);
  $('shade').addEventListener('click', closeSheet);
  $('sheetRight').addEventListener('click', function (e) { if (closest(e.target, '#sheetSave') && sheetSave) sheetSave(); });

  function colorPicker(cur) {
    return '<div class="colors" id="colorPick">' + C.COLORS.map(function (c) {
      return '<button type="button" data-color="' + c + '" class="' + (c === cur ? 'on' : '') + '" style="background:' + c + '" aria-label="Colour ' + c + '"></button>';
    }).join('') + '</div>';
  }
  function pickedColor() { var b = document.querySelector('#colorPick .on'); return b ? b.getAttribute('data-color') : C.COLORS[0]; }

  function subjectSheet(id) {
    var s = id ? subjectById(id) : null;
    var color = s ? s.color : C.COLORS[data.subjects.length % C.COLORS.length];
    var body = '<label class="l" for="f_name">Subject</label><input type="text" id="f_name" maxlength="120" placeholder="e.g. Data Structures" value="' + esc(s ? s.name : '') + '">' +
      '<div class="row2"><div><label class="l" for="f_exam">Exam date</label><input type="date" id="f_exam" value="' + esc(s ? s.exam : '') + '"></div>' +
      '<div><label class="l" for="f_time">Time (optional)</label><input type="time" id="f_time" value="' + esc(s ? s.time : '') + '"></div></div>' +
      '<label class="l">Colour</label>' + colorPicker(color);
    if (!s) body += '<label class="l" for="f_paste">Syllabus (optional)</label><textarea id="f_paste" rows="6" placeholder="Paste or type it here. One topic per line.&#10;&#10;Unit 1: Algebra&#10;- Matrices&#10;- Determinants"></textarea><div id="f_pv" class="pv"></div>';
    if (s) body += '<div class="btns" style="margin-top:28px"><button class="btn danger wide" type="button" data-sact="deleteSubject" data-s="' + s.id + '">Delete subject</button></div>';
    openSheet(s ? 'Edit subject' : 'New subject', body, s ? 'Save' : 'Add', function () {
      var name = $('f_name').value.trim();
      if (!name) { $('f_name').focus(); toast('Give the subject a name.'); return; }
      var exam = $('f_exam').value, time = $('f_time').value;
      if (exam && C.dayFromIso(exam) === null) { toast('That exam date doesn\u2019t look right.'); return; }
      if (s) { s.name = name.slice(0, 120); s.exam = exam || ''; s.time = C.validTime(time) ? time : ''; s.color = pickedColor(); }
      else {
        s = C.newSubject(name.slice(0, 120), pickedColor(), exam, time);
        C.parseSyllabus($('f_paste').value).forEach(function (u) { s.units.push(C.newUnit(u.name, u.topics)); });
        data.subjects.push(s);
      }
      save(); closeSheet();
      route.tab = route.tab === 'settings' ? 'subjects' : route.tab;
      go(route.tab, s.id);
    });
    if (!s) $('f_paste').addEventListener('input', function () { $('f_pv').innerHTML = previewHtml($('f_paste').value); });
    if (!s) setTimeout(function () { try { $('f_name').focus(); } catch (e) { /* ignore */ } }, 50);
  }
  function previewHtml(text) {
    var u = C.parseSyllabus(text);
    if (!u.length) return '';
    var n = 0; u.forEach(function (x) { n += x.topics.length; });
    var out = 'Found ' + plural(u.length, 'unit') + ' and ' + plural(n, 'topic') + '.';
    u.slice(0, 6).forEach(function (x) {
      out += '<b>' + esc(x.name) + '</b><ul>' + x.topics.slice(0, 6).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + (x.topics.length > 6 ? '<li>and ' + (x.topics.length - 6) + ' more</li>' : '') + '</ul>';
    });
    if (u.length > 6) out += '<b>and ' + plural(u.length - 6, 'more unit') + '</b>';
    return out;
  }
  function pasteSheet(sid) {
    var s = subjectById(sid); if (!s) return;
    var body = '<p class="muted" style="margin-top:4px">Paste the syllabus from your college site, a PDF or notes. Lines starting with Unit, Chapter or Module, or ending with a colon, become units. Every other line is a topic. Commas after "Unit 1:" split topics too.</p>' +
      '<textarea id="f_paste" rows="10" placeholder="Unit 1: Mechanics&#10;- Newton\u2019s laws&#10;- Work and energy&#10;&#10;Unit 2: Heat, Thermodynamics, Kinetic theory"></textarea><div id="f_pv" class="pv"></div>';
    openSheet('Paste syllabus', body, 'Add', function () {
      var units = C.parseSyllabus($('f_paste').value);
      if (!units.length) { toast('Paste some topics first.'); return; }
      var added = 0;
      units.forEach(function (pu) {
        var same = null;
        s.units.forEach(function (u) { if (u.name.toLowerCase() === pu.name.toLowerCase()) same = u; });
        if (same) pu.topics.forEach(function (t) { same.topics.push(C.newTopic(t)); added++; });
        else { s.units.push(C.newUnit(pu.name, pu.topics)); added += pu.topics.length; }
      });
      save(); closeSheet(); render();
      toast('Added ' + plural(added, 'topic'));
    });
    $('f_paste').addEventListener('input', function () { $('f_pv').innerHTML = previewHtml($('f_paste').value); });
  }
  function unitSheet(sid, uid) {
    var s = subjectById(sid); if (!s) return;
    var u = uid ? findUnit(s, uid) : null;
    var body = '<label class="l" for="f_uname">Unit name</label><input type="text" id="f_uname" maxlength="120" placeholder="e.g. Unit 3: Trees" value="' + esc(u ? u.name : '') + '">';
    if (u && u.topics.length) {
      body += '<label class="l">Topics</label><div id="tList">' + u.topics.map(function (t) {
        return '<div class="tRow" data-t="' + t.id + '"><input type="text" maxlength="200" value="' + esc(t.name) + '" aria-label="Topic name">' +
          '<button type="button" class="more" data-sact="upTopic" aria-label="Move up">' + I.up + '</button>' +
          '<button type="button" class="more" data-sact="dropTopic" aria-label="Remove topic">' + I.x + '</button></div>';
      }).join('') + '</div>';
    }
    body += '<label class="l" for="f_new">' + (u ? 'Add topics' : 'Topics') + ' (one per line)</label><textarea id="f_new" rows="5" placeholder="Binary trees&#10;Tree traversals&#10;Heaps"></textarea>';
    if (u) body += '<div class="btns" style="margin-top:28px"><button class="btn danger wide" type="button" data-sact="deleteUnit" data-s="' + s.id + '" data-u="' + u.id + '">Delete unit</button></div>';
    openSheet(u ? 'Edit unit' : 'New unit', body, u ? 'Save' : 'Add', function () {
      var name = $('f_uname').value.trim();
      var lines = $('f_new').value.split(/\r?\n/).map(function (x) { return x.replace(/^\s*(?:[-*\u2022]|\d{1,3}[.)])\s*/, '').trim(); }).filter(Boolean);
      if (!u) {
        if (!name && !lines.length) { toast('Give the unit a name or some topics.'); return; }
        s.units.push(C.newUnit(name || 'Unit ' + (s.units.length + 1), lines));
      } else {
        u.name = (name || u.name).slice(0, 120);
        var keep = [];
        Array.prototype.forEach.call(document.querySelectorAll('#tList .tRow'), function (row) {
          if (row.classList.contains('gone')) return;
          var t = null; u.topics.forEach(function (x) { if (x.id === row.getAttribute('data-t')) t = x; });
          if (!t) return;
          var v = row.querySelector('input').value.trim();
          if (v) t.name = v.slice(0, 200);
          keep.push(t);
        });
        u.topics = keep;
        lines.forEach(function (l) { u.topics.push(C.newTopic(l.slice(0, 200))); });
      }
      save(); closeSheet(); render();
    });
  }
  function samplesSheet() {
    var body = '<p class="muted" style="margin-top:4px">Add a ready-made subject to see how it works. You can rename it, change topics, or delete it later.</p><div class="group">' +
      C.SAMPLES.map(function (x) {
        var n = 0; x.units.forEach(function (u) { n += u[1].length; });
        return '<div class="cell tap" data-sact="addSample" data-k="' + x.key + '"><span class="dot" style="background:' + x.color + '"></span><div class="grow"><div class="t">' + esc(x.name) + '</div><div class="t2">' + plural(x.units.length, 'unit') + ', ' + plural(n, 'topic') + '</div></div>' + I.plus + '</div>';
      }).join('') + '</div>';
    openSheet('Sample subjects', body);
  }
  $('sheetBody').addEventListener('click', function (e) {
    var c = closest(e.target, '#colorPick button');
    if (c) { Array.prototype.forEach.call(document.querySelectorAll('#colorPick button'), function (b) { b.classList.remove('on'); }); c.classList.add('on'); return; }
    var a = closest(e.target, '[data-sact]');
    if (!a) return;
    var act = a.getAttribute('data-sact');
    if (act === 'deleteSubject') {
      var s = subjectById(a.getAttribute('data-s'));
      if (s && window.confirm('Delete ' + s.name + ' and all its ticks? This can\u2019t be undone.')) {
        data.subjects = data.subjects.filter(function (x) { return x.id !== s.id; });
        Object.keys(data.log).forEach(function (k) { delete data.log[k][s.id]; if (!Object.keys(data.log[k]).length) delete data.log[k]; });
        save(); closeSheet(); go(route.from || 'subjects');
        toast('Deleted ' + s.name);
      }
    } else if (act === 'deleteUnit') {
      var s2 = subjectById(a.getAttribute('data-s')), u = s2 && findUnit(s2, a.getAttribute('data-u'));
      if (u && window.confirm('Delete ' + u.name + ' and its ' + plural(u.topics.length, 'topic') + '?')) {
        s2.units = s2.units.filter(function (x) { return x.id !== u.id; });
        save(); closeSheet(); render();
      }
    } else if (act === 'dropTopic') {
      var row = closest(a, '.tRow'); row.classList.toggle('gone');
    } else if (act === 'upTopic') {
      var r2 = closest(a, '.tRow'), prev = r2.previousElementSibling;
      if (prev) r2.parentNode.insertBefore(r2, prev);
    } else if (act === 'addSample') {
      var sj = C.sampleSubject(a.getAttribute('data-k'), '');
      var k = 2, base = sj.name;
      while (data.subjects.some(function (x) { return x.name === sj.name; })) sj.name = base + ' ' + (k++);
      data.subjects.push(sj); save(); closeSheet();
      go(route.tab === 'settings' ? 'subjects' : route.tab, sj.id);
      toast('Added ' + sj.name + '. Tap Edit to set the exam date.');
    }
  });

  // ---------------------------------------------------------------- main clicks
  view.addEventListener('click', onAct);
  $('bar').addEventListener('click', onAct);
  function onAct(e) {
    var a = closest(e.target, '[data-act]');
    if (!a) return;
    var act = a.getAttribute('data-act');
    if (act === 'tick') { e.stopPropagation(); tick(a.getAttribute('data-t'), parseInt(a.getAttribute('data-r'), 10)); }
    else if (act === 'tickNext') tick(a.getAttribute('data-t'), null, true);
    else if (act === 'open') go(route.tab, a.getAttribute('data-s'));
    else if (act === 'newSubject') subjectSheet(null);
    else if (act === 'editSubject') subjectSheet(a.getAttribute('data-s'));
    else if (act === 'samples') samplesSheet();
    else if (act === 'paste') pasteSheet(a.getAttribute('data-s'));
    else if (act === 'newUnit') unitSheet(a.getAttribute('data-s'), null);
    else if (act === 'editUnit') { e.stopPropagation(); unitSheet(a.getAttribute('data-s'), a.getAttribute('data-u')); }
    else if (act === 'toggleUnit') { var id = a.getAttribute('data-u'); collapsed[id] = !collapsed[id]; var y = scroller.scrollTop; render(); scroller.scrollTop = y; }
    else if (act === 'theme') { data.settings.theme = a.getAttribute('data-v'); save(); applyTheme(); render(); }
    else if (act === 'rounds') { data.settings.rounds = +a.getAttribute('data-v'); save(); render(); }
    else if (act === 'buffer') { data.settings.buffer = +a.getAttribute('data-v'); save(); render(); }
    else if (act === 'rest') {
      var d = +a.getAttribute('data-v'), rest = data.settings.rest, i = rest.indexOf(d);
      if (i >= 0) rest.splice(i, 1); else if (rest.length < 6) rest.push(d); else toast('Keep at least one study day.');
      save(); render();
    }
    else if (act === 'ics') exportIcs();
    else if (act === 'backup') exportBackup();
    else if (act === 'restore') { $('fileIn').value = ''; $('fileIn').click(); }
    else if (act === 'wipe') wipe();
  }

  // ---------------------------------------------------------------- Settings
  function seg(act, cur, opts) {
    return '<div class="seg">' + opts.map(function (o) {
      return '<button type="button" data-act="' + act + '" data-v="' + o[0] + '" class="' + (String(o[0]) === String(cur) ? 'on' : '') + '">' + o[1] + '</button>';
    }).join('') + '</div>';
  }
  function renderSettings() {
    setBar('Settings');
    var st = data.settings, withDates = data.subjects.filter(function (s) { return C.dayFromIso(s.exam) !== null; }).length;
    var support = safeUrl(CONFIG.supportUrl);
    var out = '<h1 class="large">Settings</h1><p class="sub">' + esc(CONFIG.tagline) + '</p>' +
      '<h3>Appearance</h3><div class="group pad">' + seg('theme', st.theme, [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']]) + '</div>' +
      '<h3>Revision rounds</h3><div class="group pad">' + seg('rounds', st.rounds, [[1, 'Read only'], [2, '+1 revision'], [3, '+2 revisions']]) +
      '<p class="tiny" style="margin:10px 2px 0">Each topic gets a circle for each round: R for the first read, then 1 and 2 for revisions. The daily target counts every round.</p></div>' +
      '<h3>Spare days before each exam</h3><div class="group pad">' + seg('buffer', st.buffer, [[0, 'None'], [1, '1 day'], [2, '2 days'], [3, '3 days'], [7, '1 week']]) +
      '<p class="tiny" style="margin:10px 2px 0">The plan aims to finish this many days early, so you have time for a last look.</p></div>' +
      '<h3>Rest days</h3><div class="group pad"><div class="days">' + C.WEEKDAYS.map(function (w, i) {
        return '<button type="button" data-act="rest" data-v="' + i + '" class="' + (st.rest.indexOf(i) >= 0 ? 'on' : '') + '">' + w + '</button>';
      }).join('') + '</div><p class="tiny" style="margin:10px 2px 0">No target on these days. The work moves to the other days.</p></div>' +
      '<h3>Calendar</h3><div class="group">' +
      '<div class="cell tap" data-act="ics">' + '<span style="color:var(--blue)">' + I.cal + '</span><div class="grow"><div class="t">Add exam dates to your calendar</div><div class="t2">' + (withDates ? plural(withDates, 'exam') + ', with reminders a week and a day before' : 'Set exam dates first') + '</div></div>' + I.chev + '</div></div>' +
      '<p class="tiny" style="margin:0 16px 4px">On iPhone: Save to Files, open the file in the Files app, then tap Add All.</p>' +
      '<h3>Backup</h3><div class="group">' +
      '<div class="cell tap" data-act="backup"><div class="grow"><div class="t" style="color:var(--blue)">Back up everything</div><div class="t2">Saves one file with your subjects, ticks and settings</div></div></div>' +
      '<div class="cell tap" data-act="restore"><div class="grow"><div class="t" style="color:var(--blue)">Restore from a backup</div><div class="t2">Replaces what\u2019s on this device</div></div></div>' +
      '<div class="cell tap" data-act="wipe"><div class="grow"><div class="t" style="color:var(--red)">Delete everything</div></div></div></div>' +
      '<p class="tiny" style="margin:0 16px">Your syllabus is saved on this device only. Back up now and then, and before you clear Safari\u2019s website data.</p>' +
      '<h3>About</h3><div class="group"><div class="cell"><div class="grow">' + esc(CONFIG.appName) + '</div><span class="val">Version ' + C.VERSION + '</span></div>' +
      (support ? '<a class="cell tap" href="' + esc(support) + '" target="_blank" rel="noopener"><div class="grow" style="color:var(--blue)">' + esc(CONFIG.supportLabel) + '</div>' + I.chev + '</a>' : '') + '</div>';
    view.innerHTML = out;
  }

  // ---------------------------------------------------------------- files out
  function isIOS() { return /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function saveFile(name, text, type) {
    var blob = new Blob([text], { type: type });
    var file = null;
    try { file = new File([blob], name, { type: type }); } catch (e) { /* old browsers */ }
    if (file && isIOS() && navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: name }).catch(function (err) { if (!err || err.name !== 'AbortError') download(name, blob); });
      return;
    }
    download(name, blob);
  }
  function download(name, blob) {
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; a.rel = 'noopener';
    document.body.appendChild(a); a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 1500);
  }
  function stamp() { var d = new Date(); return C.isoFromDay(C.todayDay(d)); }
  function exportIcs() {
    var r = C.makeIcs(data.subjects, CONFIG.appName, new Date());
    if (!r.count) { toast('Set an exam date on a subject first.'); return; }
    saveFile('exam-dates.ics', r.text, 'text/calendar');
    toast(plural(r.count, 'exam') + ' in the calendar file');
  }
  function exportBackup() {
    saveFile('syllabus-backup-' + stamp() + '.json', JSON.stringify({ app: CONFIG.appName, version: C.VERSION, saved: new Date().toISOString(), subjects: data.subjects, settings: data.settings, log: data.log }, null, 1), 'application/json');
  }
  $('fileIn').addEventListener('change', function () {
    var f = this.files && this.files[0];
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) { toast('That file is too big to be a backup.'); return; }
    var rd = new FileReader();
    rd.onload = function () {
      var next;
      try { next = C.cleanData(JSON.parse(String(rd.result))); }
      catch (e) { toast(e && /backup/.test(e.message) ? e.message : 'Couldn\u2019t read that file. Pick a backup saved from this app.'); return; }
      if (!window.confirm('Replace what\u2019s here with ' + plural(next.subjects.length, 'subject') + ' from the backup?')) return;
      data = next; save(); applyTheme(); go('subjects');
      toast('Restored ' + plural(next.subjects.length, 'subject'));
    };
    rd.onerror = function () { toast('Couldn\u2019t open that file.'); };
    rd.readAsText(f);
  });
  function wipe() {
    if (!window.confirm('Delete every subject, tick and setting on this device? Back up first if you might want them.')) return;
    data = C.emptyData(); save(); applyTheme(); go('today');
    toast('Everything deleted');
  }

  // ---------------------------------------------------------------- start
  load();
  applyTheme();
  $('brandName').textContent = CONFIG.appName;
  document.title = CONFIG.appName;
  render();
  // A new day starts while the app stays open: redraw so targets and dates move on.
  var shownDay = today();
  function refreshIfNewDay() { if (today() !== shownDay) { shownDay = today(); render(); } }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refreshIfNewDay(); });
  setInterval(refreshIfNewDay, 60000);
  // Another tab changed the data.
  window.addEventListener('storage', function (e) { if (e.key === CONFIG.storageKey) { load(); applyTheme(); render(); } });
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* ignore */ }
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { /* offline support off */ }); });
  }
  // For tests and for anyone extending the app.
  window.SyllabusApp = { get data() { return data; }, render: render, go: go, tick: tick, today: today };
}());
