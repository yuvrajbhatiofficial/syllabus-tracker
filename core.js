/*
 * Syllabus Tracker core: dates, progress, pace maths, syllabus paste parser, calendar file, backup checks.
 * No dependencies. Runs in the browser (window.STCore) and in Node (require) for tests.
 * Written for Safari 15 and newer, so it avoids newer JavaScript features.
 */
(function (root) {
  'use strict';

  var VERSION = '1.0.0';
  var DAY = 86400000;
  var MAX_ROUNDS = 3;
  var ROUND_NAMES = ['First read', 'Revision 1', 'Revision 2'];
  var ROUND_SHORT = ['R', '1', '2'];
  var COLORS = ['#007aff', '#30b0c7', '#5856d6', '#af52de', '#ff2d55', '#ff9500', '#34c759', '#8e8e93'];

  // ------------------------------------------------------------------ helpers
  function pad2(n) { return ('0' + n).slice(-2); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 9); }
  function str(v) { return v === undefined || v === null ? '' : String(v); }
  function clampInt(v, lo, hi, dflt) {
    var n = parseInt(v, 10);
    if (!isFinite(n)) return dflt;
    return Math.max(lo, Math.min(hi, n));
  }

  // Day numbers: whole days since 1970-01-01, counted on the calendar date itself (no time zone drift).
  function dayFromIso(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(iso));
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    var t = Date.UTC(y, mo - 1, d);
    var back = new Date(t);
    if (back.getUTCDate() !== d) return null; // 31 Feb and friends
    return Math.round(t / DAY);
  }
  function isoFromDay(n) {
    var d = new Date(n * DAY);
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  }
  // Today's day number on the person's own clock.
  function todayDay(now) {
    var d = now || new Date();
    return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
  }
  function weekday(n) { return new Date(n * DAY).getUTCDay(); } // 0 = Sunday
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function fmtDay(n, withWeekday) {
    var d = new Date(n * DAY);
    return (withWeekday ? WEEKDAYS[d.getUTCDay()] + ', ' : '') + d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
  }
  function fmtDayShort(n) { var d = new Date(n * DAY); return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()]; }

  // ------------------------------------------------------------------ data shape
  function defaultSettings() {
    return { theme: 'auto', rounds: 3, buffer: 1, rest: [] };
  }
  function emptyData() {
    return { v: 1, subjects: [], settings: defaultSettings(), log: {} };
  }
  function newTopic(name) { return { id: uid(), name: str(name).trim(), d: [0, 0, 0] }; }
  function newUnit(name, topics) {
    var u = { id: uid(), name: str(name).trim(), topics: [] };
    (topics || []).forEach(function (t) { if (str(t).trim()) u.topics.push(newTopic(t)); });
    return u;
  }
  function newSubject(name, color, exam, examTime) {
    return { id: uid(), name: str(name).trim() || 'Untitled subject', color: color || COLORS[0], exam: dayFromIso(exam) !== null ? exam : '', time: validTime(examTime) ? examTime : '', units: [], created: Date.now() };
  }
  function validTime(t) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(str(t)); }

  // ------------------------------------------------------------------ progress
  function roundsOf(settings) { return clampInt(settings && settings.rounds, 1, MAX_ROUNDS, 3); }
  function allTopics(subject) {
    var out = [];
    (subject.units || []).forEach(function (u) { (u.topics || []).forEach(function (t) { out.push(t); }); });
    return out;
  }
  // Rounds a topic has finished, counting only the rounds in use.
  function topicDone(topic, rounds) {
    var c = 0;
    for (var i = 0; i < rounds; i++) if (topic.d[i]) c++;
    return c;
  }
  // Next round to tick, in order. -1 when every round in use is ticked.
  function nextRound(topic, rounds) {
    for (var i = 0; i < rounds; i++) if (!topic.d[i]) return i;
    return -1;
  }
  function statsOfTopics(topics, rounds) {
    var s = { topics: topics.length, rounds: rounds, byRound: [], done: 0, total: topics.length * rounds, pct: 0, firstPct: 0, finished: 0 };
    for (var r = 0; r < rounds; r++) s.byRound.push(0);
    topics.forEach(function (t) {
      var all = true;
      for (var r2 = 0; r2 < rounds; r2++) { if (t.d[r2]) { s.byRound[r2]++; s.done++; } else all = false; }
      if (all) s.finished++;
    });
    s.pct = s.total ? s.done / s.total : 0;
    s.firstPct = s.topics ? s.byRound[0] / s.topics : 0;
    return s;
  }
  function subjectStats(subject, rounds) { return statsOfTopics(allTopics(subject), rounds); }
  function unitStats(unit, rounds) { return statsOfTopics(unit.topics || [], rounds); }

  // ------------------------------------------------------------------ pace
  // Study days from today up to the last planned day, skipping rest days.
  function countStudyDays(fromDay, lastDay, rest) {
    var n = 0;
    for (var d = fromDay; d <= lastDay; d++) if (!rest || rest.indexOf(weekday(d)) < 0) n++;
    return n;
  }
  /*
   * How much to do each day to finish before the exam.
   * - Plan to finish `buffer` days before the exam day, so those days stay free for a last look.
   * - Rest days are skipped.
   * - doneToday: rounds ticked today for this subject. They count toward today's target,
   *   so the target doesn't shrink while you work through the day.
   */
  function pace(subject, settings, today, doneToday) {
    var rounds = roundsOf(settings);
    var buffer = clampInt(settings && settings.buffer, 0, 14, 1);
    var rest = (settings && settings.rest) || [];
    var st = subjectStats(subject, rounds);
    var remaining = st.total - st.done;
    var remFirst = st.topics - st.byRound[0];
    var remRev = remaining - remFirst;
    doneToday = Math.max(0, doneToday || 0);
    var exam = dayFromIso(subject.exam);
    var p = {
      stats: st, remaining: remaining, remFirst: remFirst, remRev: remRev, doneToday: doneToday,
      exam: exam, daysLeft: null, studyDays: 0, perDay: 0, perDayFirst: 0, perDayRev: 0,
      finishBy: null, status: 'none', restToday: !!(rest.length && rest.indexOf(weekday(today)) >= 0), tight: false,
      todayLeft: 0, todayMet: false
    };
    if (!st.topics) p.status = 'empty';
    if (exam === null) { if (st.topics && remaining === 0) p.status = 'done'; else if (st.topics) p.status = 'nodate'; return p; }
    p.daysLeft = exam - today;
    if (exam < today) { p.status = 'past'; return p; }
    if (!st.topics) { p.status = 'empty'; return p; }
    if (remaining === 0) { p.status = 'done'; return p; }
    if (exam === today) { p.status = 'today'; return p; }
    var last = exam - 1 - buffer;
    var days = last >= today ? countStudyDays(today, last, rest) : 0;
    p.finishBy = last;
    if (days === 0) {
      // Not enough room with the spare days and rest days: use every day before the exam.
      p.tight = true;
      last = exam - 1;
      days = last - today + 1;
      p.finishBy = last;
    }
    p.studyDays = days;
    var work = remaining + doneToday; // the work there was at the start of today
    p.perDay = Math.ceil(work / days);
    var readToday = 0;
    allTopics(subject).forEach(function (t) { if (t.d[0] === today) readToday++; });
    var workFirst = remFirst + readToday; // first reads still open at the start of today
    p.perDayFirst = Math.min(p.perDay, Math.ceil(workFirst / days));
    p.perDayRev = Math.max(0, p.perDay - p.perDayFirst);
    if (p.restToday && !p.tight) { p.todayLeft = 0; p.todayMet = true; }
    else { p.todayLeft = Math.max(0, Math.min(remaining, p.perDay - doneToday)); p.todayMet = p.todayLeft === 0; }
    p.status = p.tight ? 'tight' : 'plan';
    return p;
  }

  // ------------------------------------------------------------------ daily log and streak
  function logAdd(log, today, subjectId, delta) {
    var k = String(today);
    var day = log[k] || (log[k] = {});
    day[subjectId] = Math.max(0, (day[subjectId] || 0) + delta);
    if (!day[subjectId]) delete day[subjectId];
    if (!Object.keys(day).length) delete log[k];
  }
  function doneOn(log, day, subjectId) {
    var e = log[String(day)];
    if (!e) return 0;
    if (subjectId) return e[subjectId] || 0;
    var n = 0; for (var k in e) if (Object.prototype.hasOwnProperty.call(e, k)) n += e[k];
    return n;
  }
  function pruneLog(log, today, keepDays) {
    keepDays = keepDays || 400;
    Object.keys(log).forEach(function (k) { if (+k < today - keepDays) delete log[k]; });
  }
  // Days in a row with at least one tick. Today without ticks yet doesn't break the streak.
  function streak(log, today) {
    var n = 0, d = today;
    if (!doneOn(log, d)) d--;
    while (doneOn(log, d) > 0) { n++; d--; }
    return n;
  }
  // Tick or untick one round of a topic. Returns +1, -1 or 0 (no change) for the daily log.
  function setRound(topic, round, on, today) {
    if (on && !topic.d[round]) { topic.d[round] = today; return 1; }
    if (!on && topic.d[round]) { var was = topic.d[round]; topic.d[round] = 0; return was === today ? -1 : 0; }
    return 0;
  }

  // ------------------------------------------------------------------ paste a syllabus
  /*
   * Turns pasted text into units and topics.
   *   Unit 1: Algebra            -> unit "Unit 1: Algebra"; lines under it are topics
   *   Unit II: Sets, Relations    -> unit "Unit II", topics "Sets" and "Relations"
   *   # Mechanics  /  Mechanics:  -> unit
   *   - Newton's laws / 1. Work   -> topic (bullets and numbers are stripped)
   * Lines with no unit above them go into one unit called "Topics".
   */
  var UNIT_WORD = /^(unit|chapter|module|part|section|block|paper|lesson|week|topic\s+group)\s*[-.:]?\s*([0-9]+|[ivxlc]+|[a-z])\b\s*[-.:)\u2013\u2014]?\s*(.*)$/i;
  function cleanTopic(s) {
    return s.replace(/^\s*(?:[-*\u2022\u25CF\u25AA\u2013\u2014>]+|\(?[0-9]{1,3}[.)]|\(?[a-z][.)](?=\s)|\(?[ivx]{1,5}[.)](?=\s))\s*/i, '').replace(/\s+/g, ' ').replace(/[.;,]+$/, '').trim();
  }
  function splitList(s) {
    return s.split(/\s*[;,\u2022|]\s*|\s+[\u2013\u2014]\s+/).map(cleanTopic).filter(function (x) { return x.length > 0; });
  }
  function parseSyllabus(text) {
    var lines = str(text).replace(/\r\n?/g, '\n').split('\n');
    var units = [], cur = null;
    function startUnit(name) { cur = { name: name.slice(0, 120), topics: [] }; units.push(cur); }
    function addTopic(name) {
      name = name.slice(0, 200);
      if (!name) return;
      if (!cur) startUnit('Topics');
      cur.topics.push(name);
    }
    lines.forEach(function (raw) {
      var line = raw.replace(/\t/g, '    ');
      var t = line.trim();
      if (!t) return;
      var indented = /^\s{2,}/.test(line);
      var bullet = /^\s*(?:[-*\u2022\u25CF\u25AA>]|\(?[0-9]{1,3}[.)]\s|\(?[a-z][.)]\s)/i.test(line);
      var m;
      if (/^#+\s*/.test(t)) { startUnit(t.replace(/^#+\s*/, '').replace(/:$/, '').trim() || 'Unit'); return; }
      if (!indented && !bullet && (m = UNIT_WORD.exec(t))) {
        var head = t.slice(0, t.length - m[3].length).replace(/[\s\-.:)\u2013\u2014]+$/, '').trim();
        var rest = m[3].trim();
        var items = splitList(rest);
        if (items.length >= 2) { startUnit(head); items.forEach(addTopic); }
        else startUnit(rest ? head + ': ' + rest.replace(/[:.]$/, '') : head);
        return;
      }
      if (!indented && !bullet && /:$/.test(t) && t.length <= 80) { startUnit(t.replace(/:$/, '').trim()); return; }
      if (!indented && !bullet && /:\s*\S/.test(t) && t.indexOf(':') <= 60) {
        // "Mechanics: Newton's laws, Work and energy, Momentum"
        var i = t.indexOf(':');
        var listed = splitList(t.slice(i + 1));
        if (listed.length >= 2) { startUnit(t.slice(0, i).trim()); listed.forEach(addTopic); return; }
      }
      addTopic(cleanTopic(t));
    });
    return units.filter(function (u) { return u.topics.length || units.length === 1; });
  }

  // ------------------------------------------------------------------ calendar file (.ics)
  function icsEscape(s) { return str(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
  // Lines over 75 characters are folded, as the format asks. Counted in characters, which is safe for ASCII
  // and still accepted by Apple, Google and Outlook calendars for other text.
  function fold(line) {
    var out = [], first = true;
    while (line.length > (first ? 75 : 74)) { var n = first ? 75 : 74; out.push((first ? '' : ' ') + line.slice(0, n)); line = line.slice(n); first = false; }
    out.push((first ? '' : ' ') + line);
    return out.join('\r\n');
  }
  function icsStamp(now) {
    var d = now || new Date();
    return d.getUTCFullYear() + pad2(d.getUTCMonth() + 1) + pad2(d.getUTCDate()) + 'T' + pad2(d.getUTCHours()) + pad2(d.getUTCMinutes()) + pad2(d.getUTCSeconds()) + 'Z';
  }
  function makeIcs(subjects, appName, now) {
    var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//' + icsEscape(appName || 'Syllabus Tracker') + '//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    var stamp = icsStamp(now), count = 0;
    subjects.forEach(function (s) {
      var day = dayFromIso(s.exam);
      if (day === null) return;
      count++;
      var ymd = s.exam.replace(/-/g, '');
      L.push('BEGIN:VEVENT');
      L.push('UID:exam-' + String(s.id).replace(/[^a-z0-9]/gi, '') + '-' + ymd + '@syllabus-tracker');
      L.push('DTSTAMP:' + stamp);
      if (validTime(s.time)) {
        var hm = s.time.replace(':', '');
        L.push('DTSTART:' + ymd + 'T' + hm + '00');
        var end = (parseInt(s.time.slice(0, 2), 10) + 3);
        if (end > 23) L.push('DURATION:PT3H'); else L.push('DTEND:' + ymd + 'T' + pad2(end) + s.time.slice(3) + '00');
      } else {
        L.push('DTSTART;VALUE=DATE:' + ymd);
        L.push('DTEND;VALUE=DATE:' + isoFromDay(day + 1).replace(/-/g, ''));
      }
      L.push('SUMMARY:' + icsEscape('Exam: ' + s.name));
      L.push('DESCRIPTION:' + icsEscape('Added from ' + (appName || 'Syllabus Tracker') + '.'));
      L.push('TRANSP:OPAQUE');
      // Reminders a week before and a day before. All-day events start at midnight, so -PT15H is 9 AM the day before.
      var allDay = !validTime(s.time);
      [allDay ? '-P6DT15H' : '-P7D', allDay ? '-PT15H' : '-P1D'].forEach(function (tr, i) {
        L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEscape((i ? 'Tomorrow: ' : 'In a week: ') + s.name + ' exam'), 'TRIGGER:' + tr, 'END:VALARM');
      });
      L.push('END:VEVENT');
    });
    L.push('END:VCALENDAR');
    return { text: L.map(fold).join('\r\n') + '\r\n', count: count };
  }

  // ------------------------------------------------------------------ backup checks
  // Takes anything (a parsed backup file) and returns clean data, or throws with a plain message.
  function cleanData(obj) {
    if (!obj || typeof obj !== 'object' || !Array.isArray(obj.subjects)) throw new Error('This file is not a Syllabus Tracker backup.');
    var out = emptyData();
    var s = obj.settings || {};
    out.settings.theme = ['auto', 'light', 'dark'].indexOf(s.theme) >= 0 ? s.theme : 'auto';
    out.settings.rounds = clampInt(s.rounds, 1, MAX_ROUNDS, 3);
    out.settings.buffer = clampInt(s.buffer, 0, 14, 1);
    out.settings.rest = Array.isArray(s.rest) ? s.rest.map(function (x) { return clampInt(x, 0, 6, -1); }).filter(function (x, i, a) { return x >= 0 && a.indexOf(x) === i; }).slice(0, 6) : [];
    var seen = {};
    function freshId(id) { id = str(id).replace(/[^a-z0-9_-]/gi, '').slice(0, 40); if (!id || seen[id]) id = uid(); seen[id] = 1; return id; }
    function dayVal(v) { var n = parseInt(v, 10); return isFinite(n) && n > 0 && n < 200000 ? n : 0; }
    obj.subjects.slice(0, 200).forEach(function (sj) {
      if (!sj || typeof sj !== 'object') return;
      var ns = { id: freshId(sj.id), name: str(sj.name).trim().slice(0, 120) || 'Untitled subject', color: /^#[0-9a-f]{6}$/i.test(str(sj.color)) ? sj.color : COLORS[0],
        exam: dayFromIso(sj.exam) !== null ? sj.exam : '', time: validTime(sj.time) ? sj.time : '', units: [], created: (+sj.created > 0 ? +sj.created : Date.now()) };
      (Array.isArray(sj.units) ? sj.units : []).slice(0, 300).forEach(function (u) {
        if (!u || typeof u !== 'object') return;
        var nu = { id: freshId(u.id), name: str(u.name).trim().slice(0, 120) || 'Unit', topics: [] };
        (Array.isArray(u.topics) ? u.topics : []).slice(0, 1000).forEach(function (t) {
          if (!t || typeof t !== 'object') return;
          var d = Array.isArray(t.d) ? t.d : [];
          nu.topics.push({ id: freshId(t.id), name: str(t.name).trim().slice(0, 200) || 'Topic', d: [dayVal(d[0]), dayVal(d[1]), dayVal(d[2])] });
        });
        ns.units.push(nu);
      });
      out.subjects.push(ns);
    });
    if (obj.log && typeof obj.log === 'object') {
      Object.keys(obj.log).forEach(function (k) {
        if (!/^\d{1,6}$/.test(k) || typeof obj.log[k] !== 'object' || !obj.log[k]) return;
        Object.keys(obj.log[k]).forEach(function (sid) {
          var n = clampInt(obj.log[k][sid], 0, 100000, 0);
          if (n > 0 && seen[sid]) { (out.log[k] || (out.log[k] = {}))[sid] = n; }
        });
      });
    }
    return out;
  }

  // ------------------------------------------------------------------ sample syllabi
  var SAMPLES = [
    { key: 'dsa', name: 'Data Structures', color: '#5856d6', units: [
      ['Basics', ['Time and space complexity', 'Big O notation', 'Recursion']],
      ['Linear structures', ['Arrays', 'Linked lists', 'Stacks', 'Queues', 'Deques']],
      ['Trees', ['Binary trees', 'Tree traversals', 'Binary search trees', 'AVL trees', 'Heaps']],
      ['Graphs', ['Graph representation', 'BFS', 'DFS', 'Shortest paths', 'Minimum spanning trees']],
      ['Sorting and searching', ['Binary search', 'Merge sort', 'Quick sort', 'Hashing']]
    ] },
    { key: 'calc', name: 'Calculus', color: '#ff9500', units: [
      ['Limits', ['Limits and continuity', 'L\'Hopital\'s rule']],
      ['Derivatives', ['Rules of differentiation', 'Chain rule', 'Implicit differentiation', 'Maxima and minima', 'Mean value theorem']],
      ['Integrals', ['Indefinite integrals', 'Integration by parts', 'Partial fractions', 'Definite integrals', 'Area under curves']],
      ['Series', ['Sequences', 'Convergence tests', 'Taylor series']]
    ] },
    { key: 'phy', name: 'Physics', color: '#30b0c7', units: [
      ['Mechanics', ['Motion in a line', 'Newton\'s laws', 'Work, energy and power', 'Rotational motion', 'Gravitation']],
      ['Heat', ['Thermal properties', 'Laws of thermodynamics', 'Kinetic theory']],
      ['Waves', ['Oscillations', 'Sound waves']],
      ['Electricity', ['Electric charges and fields', 'Current electricity', 'Magnetism', 'Electromagnetic induction']],
      ['Optics', ['Reflection and refraction', 'Wave optics']]
    ] },
    { key: 'econ', name: 'Economics', color: '#34c759', units: [
      ['Micro', ['Demand and supply', 'Elasticity', 'Consumer behaviour', 'Cost curves', 'Market structures']],
      ['Macro', ['National income', 'Money and banking', 'Inflation', 'Fiscal policy', 'Monetary policy']],
      ['Trade', ['Balance of payments', 'Exchange rates']]
    ] }
  ];
  function sampleSubject(key, exam) {
    var s = null;
    SAMPLES.forEach(function (x) { if (x.key === key) s = x; });
    if (!s) return null;
    var sj = newSubject(s.name, s.color, exam || '');
    s.units.forEach(function (u) { sj.units.push(newUnit(u[0], u[1])); });
    return sj;
  }

  var api = {
    VERSION: VERSION, DAY: DAY, MAX_ROUNDS: MAX_ROUNDS, ROUND_NAMES: ROUND_NAMES, ROUND_SHORT: ROUND_SHORT, COLORS: COLORS, WEEKDAYS: WEEKDAYS,
    uid: uid, dayFromIso: dayFromIso, isoFromDay: isoFromDay, todayDay: todayDay, weekday: weekday, fmtDay: fmtDay, fmtDayShort: fmtDayShort,
    defaultSettings: defaultSettings, emptyData: emptyData, newTopic: newTopic, newUnit: newUnit, newSubject: newSubject, validTime: validTime,
    roundsOf: roundsOf, allTopics: allTopics, topicDone: topicDone, nextRound: nextRound, subjectStats: subjectStats, unitStats: unitStats,
    countStudyDays: countStudyDays, pace: pace, logAdd: logAdd, doneOn: doneOn, pruneLog: pruneLog, streak: streak, setRound: setRound,
    parseSyllabus: parseSyllabus, makeIcs: makeIcs, cleanData: cleanData, SAMPLES: SAMPLES, sampleSubject: sampleSubject
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.STCore = api;
}(typeof self !== 'undefined' ? self : this));
