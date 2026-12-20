# Syllabus Tracker

A study tracker for exams. Add your subjects and chapters, tick them off as you study, and it tells you how many topics to cover each day to finish before the exam.

It runs in the browser, installs to the home screen like a real app, and works with no internet. No account, no server, no monthly bill. Everything stays on your own device.

## What's inside

```
app/                    the app itself (this is what you put online)
  index.html            screens and styles
  app.js                how the app works
  core.js               dates, progress and the daily target maths
  sw.js                 makes it work offline
  manifest.webmanifest  name and icon for "Add to Home Screen"
  icons/                app icons
samples/
  paste-example.txt     a syllabus to try the Paste button with
tests/core.test.js      checks for the daily target maths (optional)
README.md               this file
LICENSE.txt             what you can and can't do with it
```

## What it does

- **Subjects, units and topics.** One subject per exam. Each subject has units (or chapters), and each unit has topics.
- **Paste your syllabus.** Copy it from the college website, a PDF or your notes and paste it in. Lines that start with Unit, Chapter or Module, or end with a colon, become units. Other lines become topics. `Unit 2: Heat, Thermodynamics, Kinetic theory` becomes one unit with three topics. Bullets and numbers are cleaned off.
- **Revision rounds.** Each topic has up to three circles: R for the first read, then 1 and 2 for revisions. Pick 1, 2 or 3 rounds in Settings.
- **Daily target.** Set the exam date and the app works out how many topics to do each day, split into new topics and revision. It doesn't shrink while you work through the day, so you know when today's share is done.
- **Spare days and rest days.** Finish 1, 2, 3 or 7 days early to keep time for a last look. Mark rest days (say Sunday) and the work moves to the other days.
- **Today screen.** What to do today across every subject, the next topics to pick up (tick them right there), exams coming up this week, and your streak.
- **Exam dates in your calendar.** One tap makes a calendar file with every exam and reminders a week and a day before. Works with Apple Calendar, Google Calendar and Outlook.
- **Backup and restore** to one file. Undo for a mis-tap. Light and dark mode. Four sample subjects to try it out.

Works on iPhone (iOS 15 and later), Android, iPad, Mac and Windows, in Safari, Chrome, Edge and Firefox.

### How the daily target is worked out

Every tick counts as one piece of work: a first read is one, each revision is one. So 20 topics with 3 rounds is 60 pieces of work.

Daily target = work left ÷ study days left, rounded up.

Study days run from today to the day before the exam, minus the spare days you keep, minus your rest days. If the exam is too close for that, it uses every day left and marks the subject "Tight".

## Put it online (free)

You need any static hosting. Two easy ones:

**GitHub Pages**
1. Make a new public repository on github.com.
2. Click "uploading an existing file", and drag in everything inside the `app` folder (the files and the `icons` folder).
3. Commit, then open Settings, Pages. Set Source to "Deploy from a branch", branch `main`, folder `/ (root)`, and Save.
4. After a minute or two your app is at `https://YOUR-USERNAME.github.io/REPO-NAME/`.

**Netlify Drop**
1. Go to app.netlify.com/drop.
2. Drag the `app` folder onto the page. You get a link straight away.

Then open the link on your phone and add it to the home screen:
- **iPhone:** in Safari, tap Share, then Add to Home Screen.
- **Android:** in Chrome, tap the menu, then Install app (or Add to Home screen).

Open it once with internet so it can save itself for offline use.

Opening `index.html` straight from your computer works for a quick look, but offline mode and install only work once it's online over https.

## Make it yours

**Name and links.** Open `app/app.js`. At the top:

```js
var CONFIG = {
  appName: 'Syllabus Tracker',
  tagline: 'Tick off your syllabus. Know what is left before the exam.',
  supportUrl: '',          // e.g. 'https://yourname.gumroad.com', shown in Settings
  supportLabel: 'Get help',
  storageKey: 'syllabus_v1'
};
```

Also change the name in `index.html` (the `<title>` and `apple-mobile-web-app-title`) and in `manifest.webmanifest` (`name` and `short_name`).

**Colours.** The colours are near the top of `index.html`, in `:root` (light) and `html[data-theme=dark]` (dark). `--blue` is the main colour. Subject colours are in `COLORS` in `app/core.js`.

**Icons.** Replace the PNG files in `app/icons/` with your own, same names and sizes (180, 192 and 512 pixels square).

**Sample subjects.** Edit `SAMPLES` in `app/core.js`. Each one is a name, a colour and a list of units with their topics.

**Running two copies on one website.** Give each its own `storageKey` (in `app/app.js` and the one line in `index.html` that reads it) and its own `PREFIX` in `sw.js`.

## After you change a file

Open `app/sw.js` and change the version, for example `v1.0.0` to `v1.0.1`. Phones only fetch the new copy when this changes. Upload the changed files, then close the app fully on the phone and open it twice.

## Your data

Everything is saved in the browser on that device (localStorage). Nothing is sent anywhere. Clearing the browser's website data deletes it, so use **Settings, Back up everything** now and then.

## Tests

The `tests` folder isn't needed to run the app. If you change the maths in `core.js`, run `node tests/core.test.js` to check it.
