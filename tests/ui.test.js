// Headless check of the main flows. Run: node tests/ui.test.js app   (needs jsdom)
const fs = require('fs');
const { JSDOM } = require('jsdom');
const dir = process.argv[2] || 'app';
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
function boot(storage, now) {
  const html = fs.readFileSync(dir + '/index.html', 'utf8').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'https://example.test/', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window;
  if (storage) Object.keys(storage).forEach(k => w.localStorage.setItem(k, storage[k]));
  w.matchMedia = () => ({ matches: false, addListener() {}, addEventListener() {} });
  w.confirm = () => true;
  w.URL.createObjectURL = (b) => { w.__blob = b; return '#blob'; }; w.URL.revokeObjectURL = () => {};
  if (now) { const RealDate = w.Date; const fixed = now.getTime(); w.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(fixed); } static now() { return fixed; } }; }
  w.eval(fs.readFileSync(dir + '/core.js', 'utf8'));
  w.eval(fs.readFileSync(dir + '/app.js', 'utf8'));
  return w;
}
const NOW = new Date(2027, 0, 1, 10, 0, 0); // Fri 1 Jan 2027, 10 AM
let w = boot(null, NOW), d = w.document;
const $ = (s) => d.querySelector(s), $$ = (s) => Array.from(d.querySelectorAll(s));
const click = (el, m) => { if (!el) throw new Error('missing element: ' + (m || '')); el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); };
const setv = (el, v) => { el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };
const byText = (sel, t) => $$(sel).find(e => e.textContent.trim().indexOf(t) >= 0);
const A = () => w.SyllabusApp;
const text = () => $('#view').textContent;

ok(/Add your first subject/.test(text()), 'empty Today shows the first-subject card');
ok($$('#tabs button').length === 3, 'three tabs');

// add a subject with a pasted syllabus
click($('[data-act=newSubject]'), 'add subject');
ok($('#sheetWrap').classList.contains('open') && /New subject/.test($('#sheetTitle').textContent), 'new subject sheet opens');
setv($('#f_name'), 'Physics');
$('#f_exam').value = '2027-01-12';
setv($('#f_paste'), 'Unit 1: Mechanics\n- Newton\'s laws\n- Work and energy\n- Gravitation\n\nUnit 2: Heat, Thermodynamics, Kinetic theory');
ok(/Found 2 units and 6 topics/.test($('#f_pv').textContent), 'paste preview counts units and topics');
click($('#sheetSave'), 'save');
ok(!$('#sheetWrap').classList.contains('open'), 'sheet closes');
let s = A().data.subjects[0];
ok(s && s.name === 'Physics' && s.exam === '2027-01-12' && s.units.length === 2 && s.units[1].topics.length === 3, 'subject saved with 2 units');
ok(/Physics/.test($('#view h1').textContent) && /in 11 days/.test(text()), 'subject page opens with days left');
ok(/Do 2 topics a day/.test(text()), 'pace line: 18 ticks over 10 days = 2 a day (got: ' + ($('.pace') || {}).textContent + ')');
ok($$('.topic').length === 6 && $$('.rd').length === 18, '6 topics with 3 round circles each');

// tick by tapping the topic row, then a circle
click($$('.topic')[0], 'topic row');
s = A().data.subjects[0];
ok(s.units[0].topics[0].d[0] > 0, 'tapping a topic ticks the first read');
ok(/Ticked: Newton/.test($('#toastMsg').textContent) && !$('#toastBtn').classList.contains('hide'), 'toast with Undo');
click($$('.topic')[0], 'topic row again');
ok(s.units[0].topics[0].d[1] > 0, 'tapping again ticks revision 1');
ok(/today\u2019s target done/.test($('#toastMsg').textContent), 'target met toast after 2 ticks');
click($('#toastBtn'), 'undo');
ok(s.units[0].topics[0].d[1] === 0, 'undo puts revision 1 back');
ok(A().data.log[String(A().today())][s.id] === 1, 'undo fixes today\'s count');
const circle = $$('.rd')[5]; // topic 2, revision 2
click(circle, 'circle');
ok(s.units[0].topics[1].d[2] > 0, 'circle ticks that exact round');
click($$('.rd')[5], 'circle again');
ok(s.units[0].topics[1].d[2] === 0, 'circle unticks');
ok(A().data.log[String(A().today())][s.id] === 1, 'untick today lowers the count');

// collapse a unit
click($$('.uHead')[0], 'unit head');
ok($$('.topic').length === 3, 'collapsing unit 1 hides its topics');
click($$('.uHead')[0]);

// edit unit: rename a topic, remove one, add one
click($$('[data-act=editUnit]')[0], 'edit unit');
ok(/Edit unit/.test($('#sheetTitle').textContent) && $$('#tList .tRow').length === 3, 'unit editor lists 3 topics');
$$('#tList .tRow input')[1].value = 'Work, energy and power';
click($$('#tList [data-sact=dropTopic]')[2]);
click($$('#tList [data-sact=upTopic]')[1]);
setv($('#f_new'), 'Rotational motion\n- Momentum');
click($('#sheetSave'));
s = A().data.subjects[0];
ok(s.units[0].topics.map(t => t.name).join('|') === 'Work, energy and power|Newton\'s laws|Rotational motion|Momentum', 'unit edits: rename, move, remove, add (got ' + s.units[0].topics.map(t => t.name).join('|') + ')');
ok(s.units[0].topics[1].d[0] > 0, 'moved topic keeps its tick');

// paste more into an existing unit
click($('[data-act=paste]'));
setv($('#f_paste'), 'Unit 2: Heat, Entropy, Heat engines');
click($('#sheetSave'));
ok(s.units.length === 2 && s.units[1].topics.length === 6, 'pasting into a unit with the same name adds topics to it');

// add a unit
click($('[data-act=newUnit]'));
setv($('#f_uname'), 'Unit 3: Optics'); setv($('#f_new'), 'Mirrors\nLenses');
click($('#sheetSave'));
ok(s.units.length === 3 && s.units[2].topics.length === 2, 'new unit added');

// Today screen
click(byText('#tabs button', 'Today'));
ok(/Today\u2019s plan/.test(text()) && /Physics/.test(text()), 'Today lists the plan');
ok(/Up next/.test(text()) && $$('.chk').length > 0, 'Up next shows topics to tick');
const before = A().data.log[String(A().today())][s.id];
click($$('.chk')[0], 'up next tick');
ok(A().data.log[String(A().today())][s.id] === before + 1, 'ticking from Up next counts for today');
ok(/Next exam/.test(text()) && /11 days/.test(text()), 'next exam tile');

// sample subject, then exam date
click(byText('#tabs button', 'Subjects'));
click($('[data-act=samples]'));
click($('[data-k=dsa]'));
ok(A().data.subjects.length === 2 && /Data Structures/.test($('#view h1').textContent), 'sample added and opened');
click(byText('#bar button', 'Edit'));
$('#f_exam').value = '2027-01-05';
click($('#sheetSave'));
ok(A().data.subjects[1].exam === '2027-01-05', 'exam date set from Edit');
click($('#backBtn'));
ok(/Subjects/.test($('#view h1').textContent) && $$('.cell .ring').length === 2, 'back to Subjects with rings');
ok($$('#view .cell .t')[0].textContent === 'Data Structures', 'nearest exam first');
click(byText('#tabs button', 'Today'));
ok(/Data Structures exam in 4 days/.test(text()), 'exam within a week shows a banner');

// settings: rounds, spare days, rest days change the plan
click(byText('#tabs button', 'Settings'));
click($('[data-act=rounds][data-v="1"]'));
ok(A().data.settings.rounds === 1, 'rounds set to 1');
click($('[data-act=buffer][data-v="0"]'));
click($('[data-act=rest][data-v="0"]'));
ok(A().data.settings.buffer === 0 && A().data.settings.rest.join() === '0', 'spare days 0, Sunday rest');
click($('[data-act=theme][data-v=dark]'));
ok(d.documentElement.getAttribute('data-theme') === 'dark', 'dark mode');
click(byText('#tabs button', 'Subjects')); click($$('[data-act=open]')[1]);
ok($$('.rd').length === $$('.topic').length, 'one circle per topic with 1 round');

// calendar file
click(byText('#tabs button', 'Settings'));
click($('[data-act=ics]'));
ok(w.__blob && w.__blob.type === 'text/calendar', 'calendar file made');
ok(/2 exams/.test($('#toastMsg').textContent), 'calendar toast counts exams');

// backup and restore
click($('[data-act=backup]'));
const readBlob = (b) => new Promise(r => { const fr = new w.FileReader(); fr.onload = () => r(fr.result); fr.readAsText(b); });
(async () => {
  const json = await readBlob(w.__blob);
  const parsed = JSON.parse(json);
  ok(parsed.subjects.length === 2 && parsed.settings.rounds === 1, 'backup file has subjects and settings');
  // persisted, survives reload
  const saved = w.localStorage.getItem('syllabus_v1');
  const w2 = boot({ syllabus_v1: saved }, NOW);
  ok(w2.SyllabusApp.data.subjects.length === 2 && w2.document.documentElement.getAttribute('data-theme') === 'dark', 'data and theme survive a reload');
  // restore into a fresh app
  const w3 = boot(null, NOW);
  const file = new w3.File([json], 'b.json', { type: 'application/json' });
  const fin = w3.document.getElementById('fileIn');
  Object.defineProperty(fin, 'files', { value: [file] });
  fin.dispatchEvent(new w3.Event('change'));
  await new Promise(r => setTimeout(r, 200));
  ok(w3.SyllabusApp.data.subjects.length === 2, 'restore from backup');
  // bad file
  const w4 = boot(null, NOW);
  const fin4 = w4.document.getElementById('fileIn');
  Object.defineProperty(fin4, 'files', { value: [new w4.File(['{"x":1}'], 'x.json')] });
  fin4.dispatchEvent(new w4.Event('change'));
  await new Promise(r => setTimeout(r, 200));
  ok(/not a Syllabus Tracker backup/.test(w4.document.getElementById('toastMsg').textContent) && w4.SyllabusApp.data.subjects.length === 0, 'wrong file is refused and nothing changes');
  // broken saved data is kept aside, app still opens
  const w5 = boot({ syllabus_v1: '{oops' }, NOW);
  ok(/Add your first subject/.test(w5.document.getElementById('view').textContent) && Object.keys(w5.localStorage).some(k => /_broken_/.test(k)), 'broken saved data is kept aside and the app opens');
  // names are escaped
  const w6 = boot({ syllabus_v1: JSON.stringify({ subjects: [{ name: '<img src=x onerror=alert(1)>', exam: '2027-01-20', units: [{ name: '<b>u</b>', topics: [{ name: '<script>x</script>' }] }] }] }) }, NOW);
  ok(!w6.document.querySelector('#view img') && !w6.document.querySelector('#view script') && /<img src=x/.test(w6.document.getElementById('view').textContent), 'names with HTML are shown as text');
  // delete subject
  click(byText('#tabs button', 'Subjects')); click($$('[data-act=open]')[0]);
  click(byText('#bar button', 'Edit')); click($('[data-sact=deleteSubject]'));
  ok(A().data.subjects.length === 1, 'subject deleted');
  // new day: ticks from yesterday don't count today
  const later = boot({ syllabus_v1: w.localStorage.getItem('syllabus_v1') }, new Date(2027, 0, 2, 9, 0, 0));
  ok(later.SyllabusApp.today() === A().today() + 1 && !later.SyllabusApp.data.log[String(later.SyllabusApp.today())], 'next day starts with nothing ticked today');
  console.log('\n' + (n - fails) + ' of ' + n + ' checks pass');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL crashed', e); process.exit(1); });
