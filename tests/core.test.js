// Run: node tests/core.test.js   (from the syllabus-tracker folder)
const C = require(process.argv[2] || '../app/core.js');
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ' (got ' + JSON.stringify(a) + ')');

// dates
eq(C.isoFromDay(C.dayFromIso('2027-03-14')), '2027-03-14', 'iso round trip');
eq(C.dayFromIso('2027-02-30'), null, 'rejects 30 Feb');
eq(C.dayFromIso('2027-3-1'), null, 'rejects short form');
eq(C.todayDay(new Date(2027, 0, 5, 23, 59)), C.dayFromIso('2027-01-05'), 'today uses local calendar date late at night');
eq(C.todayDay(new Date(2027, 0, 5, 0, 1)), C.dayFromIso('2027-01-05'), 'today uses local calendar date just after midnight');
eq(C.weekday(C.dayFromIso('2026-12-20')), 0, '20 Dec 2026 is a Sunday');

// build a subject: 10 topics, 3 rounds = 30 pieces of work
const T = C.dayFromIso('2027-01-01');
const s = C.newSubject('Physics', '#007aff', '2027-01-12');
s.units.push(C.newUnit('A', ['a1', 'a2', 'a3', 'a4', 'a5']));
s.units.push(C.newUnit('B', ['b1', 'b2', 'b3', 'b4', 'b5']));
const set = { rounds: 3, buffer: 1, rest: [] };
let p = C.pace(s, set, T, 0);
eq([p.remaining, p.studyDays, p.perDay, p.finishBy], [30, 10, 3, C.dayFromIso('2027-01-10')], 'exam 12 Jan, 1 spare day: 10 study days, 3 a day, finish by 10 Jan');
eq([p.perDayFirst, p.perDayRev], [1, 2], 'split: 1 new, 2 revisions');
eq(p.daysLeft, 11, '11 days left');
eq(p.status, 'plan', 'status plan');

// ticks today keep the target steady
const log = {};
const t0 = s.units[0].topics[0];
C.logAdd(log, T, s.id, C.setRound(t0, 0, true, T));
C.logAdd(log, T, s.id, C.setRound(t0, 1, true, T));
p = C.pace(s, set, T, C.doneOn(log, T, s.id));
eq([p.remaining, p.perDay, p.todayLeft, p.todayMet], [28, 3, 1, false], 'after 2 ticks: target still 3, 1 left');
C.logAdd(log, T, s.id, C.setRound(t0, 2, true, T));
p = C.pace(s, set, T, C.doneOn(log, T, s.id));
eq([p.todayLeft, p.todayMet], [0, true], 'after 3 ticks: target met');
eq([p.perDayFirst, p.perDayRev], [1, 2], 'revision ticks don\'t change the new/revision split');
// untick today's tick lowers the log, untick of an older tick does not
C.logAdd(log, T, s.id, C.setRound(t0, 2, false, T));
eq(C.doneOn(log, T, s.id), 2, 'untick today: log back to 2');
const t1 = s.units[0].topics[1];
C.setRound(t1, 0, true, T - 3);
eq(C.setRound(t1, 0, false, T), 0, 'untick older tick: no change to today');
eq(C.setRound(t1, 0, false, T), 0, 'untick twice: no change');

// rest days
const set2 = { rounds: 1, buffer: 0, rest: [0] }; // Sundays off
const s2 = C.newSubject('Maths', '', '2027-01-08'); // Fri 1 Jan 2027 .. exam Fri 8 Jan
s2.units.push(C.newUnit('U', ['x1', 'x2', 'x3', 'x4', 'x5', 'x6', 'x7', 'x8', 'x9', 'x10', 'x11', 'x12']));
p = C.pace(s2, set2, T, 0);
eq([p.studyDays, p.perDay], [6, 2], 'Sundays off, no spare day: 6 study days (1-7 Jan minus Sun 3 Jan), 2 a day');
p = C.pace(s2, set2, C.dayFromIso('2027-01-03'), 0);
eq([p.restToday, p.todayMet, p.studyDays], [true, true, 4], 'on a rest day the target is met and 4 study days remain');

// tight: exam tomorrow with 1 spare day
const s3 = C.newSubject('Bio', '', '2027-01-02');
s3.units.push(C.newUnit('U', ['y1', 'y2', 'y3']));
p = C.pace(s3, { rounds: 2, buffer: 2, rest: [] }, T, 0);
eq([p.tight, p.studyDays, p.perDay, p.status], [true, 1, 6, 'tight'], 'exam tomorrow: tight, everything today');
// statuses
eq(C.pace(s3, set, C.dayFromIso('2027-01-02'), 0).status, 'today', 'exam today');
eq(C.pace(s3, set, C.dayFromIso('2027-01-05'), 0).status, 'past', 'exam passed');
const s4 = C.newSubject('No date', '', '');
s4.units.push(C.newUnit('U', ['z']));
eq(C.pace(s4, set, T, 0).status, 'nodate', 'no date');
s4.units[0].topics[0].d = [T, T, T];
eq(C.pace(s4, set, T, 0).status, 'done', 'all done without date');
eq(C.pace(C.newSubject('E', '', '2027-02-01'), set, T, 0).status, 'empty', 'no topics');
// rounds setting only counts rounds in use
eq(C.subjectStats(s, 1).total, 10, '1 round: 10 pieces of work');
eq(C.nextRound(t0, 3), 2, 'next round after R and 1 is 2');

// streak
const lg = {};
C.logAdd(lg, T - 2, 'a', 1); C.logAdd(lg, T - 1, 'a', 2);
eq(C.streak(lg, T), 2, 'streak counts yesterday when nothing ticked today');
C.logAdd(lg, T, 'b', 1);
eq(C.streak(lg, T), 3, 'streak 3 with today');
eq(C.doneOn(lg, T - 1), 2, 'done on day total');

// syllabus parser
let u = C.parseSyllabus('Unit 1: Algebra\n- Matrices\n- Determinants\n\nUnit 2: Calculus\n1. Limits\n2. Derivatives');
eq(u.map(x => [x.name, x.topics]), [['Unit 1: Algebra', ['Matrices', 'Determinants']], ['Unit 2: Calculus', ['Limits', 'Derivatives']]], 'units with bullets and numbers');
u = C.parseSyllabus('UNIT II: Sets, relations, functions; Logic.');
eq(u.map(x => [x.name, x.topics]), [['UNIT II', ['Sets', 'relations', 'functions', 'Logic']]], 'unit with a comma list');
u = C.parseSyllabus('Arrays\nLinked lists\nStacks');
eq(u.map(x => [x.name, x.topics]), [['Topics', ['Arrays', 'Linked lists', 'Stacks']]], 'plain list goes in one unit');
u = C.parseSyllabus('# Mechanics\nNewton\'s laws\nOptics:\n  Mirrors\n  Lenses\nThermo: Heat, Entropy');
eq(u.map(x => [x.name, x.topics]), [['Mechanics', ['Newton\'s laws']], ['Optics', ['Mirrors', 'Lenses']], ['Thermo', ['Heat', 'Entropy']]], 'heading, colon unit, inline list');
u = C.parseSyllabus('Chapter 3 - Work and energy\n\u2022 Work done\n\u2022 Power');
eq(u.map(x => [x.name, x.topics]), [['Chapter 3: Work and energy', ['Work done', 'Power']]], 'chapter with dash and dot bullets');
u = C.parseSyllabus('Week 1\n a) intro\n b) setup');
eq(u.map(x => [x.name, x.topics]), [['Week 1', ['intro', 'setup']]], 'week heading with lettered list');
eq(C.parseSyllabus('   \n\n').length, 0, 'empty paste');

// calendar file
s.time = '';
const s5 = C.newSubject('Chem', '', '2027-01-20', '09:30');
const ics = C.makeIcs([s, s5, s4], 'Syllabus Tracker', new Date(Date.UTC(2027, 0, 1, 10, 0, 0)));
eq(ics.count, 2, 'ics has the two subjects with dates');
ok(/DTSTART;VALUE=DATE:20270112\r\nDTEND;VALUE=DATE:20270113/.test(ics.text), 'all-day exam event');
ok(/DTSTART:20270120T093000\r\nDTEND:20270120T123000/.test(ics.text), 'timed exam event, 3 hours');
ok(ics.text.split('\r\n').every(l => l.length <= 75), 'lines folded to 75');
ok(/TRIGGER:-PT15H/.test(ics.text) && /TRIGGER:-P1D/.test(ics.text), 'reminders a day before');
ok(/SUMMARY:Exam: Physics/.test(ics.text), 'summary');
ok(C.makeIcs([C.newSubject('A, b; c', '', '2027-01-01')]).text.indexOf('Exam: A\\, b\\; c') > 0, 'ics escapes commas and semicolons');

// backup round trip and bad input
const data = C.emptyData(); data.subjects.push(s, s5); data.log = log; data.settings.rest = [0, 0, 9, 6];
const back = C.cleanData(JSON.parse(JSON.stringify(data)));
eq(back.subjects.length, 2, 'backup keeps subjects');
eq(back.subjects[0].units[0].topics[0].d, t0.d, 'backup keeps ticks');
eq(back.settings.rest, [0, 6], 'backup cleans rest days');
eq(C.doneOn(back.log, T, s.id), 2, 'backup keeps the daily log');
let threw = false; try { C.cleanData({ hello: 1 }); } catch (e) { threw = /not a Syllabus Tracker backup/.test(e.message); }
ok(threw, 'rejects a wrong file');
const dirty = C.cleanData({ subjects: [{ name: '<b>x</b>', color: 'red', exam: 'soon', units: [{ topics: [{ name: '', d: ['x', -5, 1e9] }, null] }] }] });
eq([dirty.subjects[0].color, dirty.subjects[0].exam, dirty.subjects[0].units[0].topics[0].d, dirty.subjects[0].units[0].topics.length], ['#007aff', '', [0, 0, 0], 1], 'cleans bad values');

// samples
const sm = C.sampleSubject('dsa', '2027-03-01');
ok(sm && sm.units.length === 5 && C.allTopics(sm).length === 22, 'sample DSA has 5 units and 22 topics');
ok(C.SAMPLES.every(x => C.sampleSubject(x.key)), 'every sample builds');

// a long run: every day tick exactly the target, finish on the planned day
const s6 = C.newSubject('Run', '', '2027-03-01'); s6.units.push(C.newUnit('U', Array.from({ length: 37 }, (_, i) => 't' + i)));
const st6 = { rounds: 3, buffer: 2, rest: [0] }, lg6 = {};
let d = C.dayFromIso('2027-01-10'), lastTick = null;
for (; d < C.dayFromIso('2027-03-01'); d++) {
  let pp = C.pace(s6, st6, d, C.doneOn(lg6, d, s6.id));
  while (pp.todayLeft > 0) {
    const top = C.allTopics(s6).find(t => C.nextRound(t, 3) >= 0); const r = C.nextRound(top, 3);
    C.logAdd(lg6, d, s6.id, C.setRound(top, r, true, d)); lastTick = d;
    pp = C.pace(s6, st6, d, C.doneOn(lg6, d, s6.id));
  }
}
ok(C.subjectStats(s6, 3).done === 111 && lastTick <= C.dayFromIso('2027-02-26'), 'following the daily target finishes all 111 by the planned day (' + C.isoFromDay(lastTick) + ')');
ok(Object.keys(lg6).every(k => C.weekday(+k) !== 0), 'no work planned on rest days');

console.log('\n' + (n - fails) + ' of ' + n + ' checks pass');
process.exit(fails ? 1 : 0);
