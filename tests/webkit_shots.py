# Screenshots in a real WebKit (Safari's engine). Run: xvfb-run python3 tests/webkit_shots.py app OUTDIR
import sys, time, subprocess, glob, json
from selenium import webdriver
app, out = sys.argv[1], sys.argv[2]
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8766', '--bind', '127.0.0.1'], cwd=app, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
opts = webdriver.WebKitGTKOptions()
mb = glob.glob('/usr/lib/x86_64-linux-gnu/webkit2gtk-4.*/MiniBrowser')
if mb: opts.binary_location = mb[0]; opts.add_argument('--automation')
d = webdriver.WebKitGTK(options=opts)
def js(s): return d.execute_script(s)
def shot(n): d.save_screenshot(f'{out}/{n}.png')
errs = []
try:
    d.set_window_size(414, 860)
    d.get('http://127.0.0.1:8766/index.html'); time.sleep(1)
    js("window.addEventListener('error', function(e){ (window.__errs = window.__errs || []).push(e.message); });")
    shot('01_empty')
    # demo data: three subjects with exam dates and some progress
    js("""
      var C = STCore, T = C.todayDay(new Date()), data = C.emptyData();
      function mk(key, inDays, frac1, frac2){ var s = C.sampleSubject(key, C.isoFromDay(T + inDays)); var all = C.allTopics(s);
        all.forEach(function(t,i){ if (i < all.length*frac1) t.d[0] = T - 3; if (i < all.length*frac2) t.d[1] = T - 1; }); return s; }
      var a = mk('dsa', 9, .55, .2), b = mk('phy', 4, .8, .45), c = mk('calc', 21, .2, 0), e = C.sampleSubject('econ', '');
      data.subjects = [a, b, c, e];
      // a few ticks today and on earlier days for the streak
      var at = C.allTopics(a); at[13].d[0] = T; at[14].d[0] = T; C.logAdd(data.log, T, a.id, 2);
      for (var k = 1; k <= 6; k++) C.logAdd(data.log, T - k, b.id, 3);
      localStorage.setItem('syllabus_v1', JSON.stringify(data));
    """)
    d.refresh(); time.sleep(1.2)
    js("window.addEventListener('error', function(e){ (window.__errs = window.__errs || []).push(e.message); });")
    shot('02_today')
    js("document.getElementById('scroll').scrollTop = 520"); time.sleep(.4); shot('03_today_upnext')
    js("document.querySelectorAll('#tabs button')[1].click()"); time.sleep(.4); shot('04_subjects')
    js("document.querySelector('[data-act=open]').click()"); time.sleep(.5); shot('05_subject')
    js("document.getElementById('scroll').scrollTop = 470"); time.sleep(.4); shot('06_subject_topics')
    js("document.querySelectorAll('.topic')[2].click()"); time.sleep(.4); shot('07_ticked_toast')
    js("document.querySelector('[data-act=paste]').click()"); time.sleep(.3)
    js("var t=document.getElementById('f_paste'); t.value='Unit 1: Sets, Relations, Functions\\nUnit 2: Probability\\n- Conditional probability\\n- Bayes theorem\\n- Random variables'; t.dispatchEvent(new Event('input'));"); time.sleep(.3)
    shot('08_paste')
    js("document.getElementById('sheetClose').click(); document.querySelector('[data-act=editSubject]').click()"); time.sleep(.4); shot('09_edit_subject')
    js("document.getElementById('sheetClose').click(); document.querySelectorAll('#tabs button')[2].click()"); time.sleep(.4); shot('10_settings')
    js("document.querySelector('[data-act=theme][data-v=dark]').click(); document.querySelectorAll('#tabs button')[0].click()"); time.sleep(.5); shot('11_dark_today')
    js("document.querySelectorAll('#tabs button')[1].click(); document.querySelector('[data-act=open]').click()"); time.sleep(.5); shot('12_dark_subject')
    d.set_window_size(1280, 820); time.sleep(.6); shot('13_desktop')
    js("document.querySelector('[data-act=theme]') || 0; var b=document.querySelectorAll('#sideNav button')[2]; b.click(); document.querySelector('[data-act=theme][data-v=light]').click(); document.querySelectorAll('#sideNav button')[0].click()"); time.sleep(.5); shot('14_desktop_light')
    errs = js("return window.__errs || []")
    print('page errors:', errs)
finally:
    d.quit(); srv.terminate()
