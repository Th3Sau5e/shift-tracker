# Work Tracker

A web app for your iPhone's Home Screen: your work schedule, a reminder 5 minutes before every punch, and an estimate of your next paycheck.

**Open it in Safari: https://th3sau5e.github.io/shift-tracker/**, tap Share, then **Add to Home Screen**. Open it from there and set it up.

What you enter stays on your phone. This repository holds only the code, with nobody's pay or schedule in it. **Alerts > Copy my backup code** gives you a copy to keep. That code holds your data, so don't post it publicly.

## Reminders with the app closed

A web app can't alert you by itself while it's closed, so a small service of your own sends the reminders. It runs on Cloudflare's free plan and gets only your alert times and your phone's notification address.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Th3Sau5e/shift-tracker/tree/main/reminders)

1. Tap the button above and make a free Cloudflare account, or sign in.
2. Connect GitHub when it asks, keep the names it suggests, and tap **Create and deploy**.
3. When it finishes, open the service's address. It ends in `workers.dev` and says your reminder service is running. Copy that address.
4. In Work Tracker, open **Alerts**, paste the address, tap **Turn on reminders** and allow notifications. Then send yourself a test.

You need iOS 16.4 or later, and internet on the phone when a reminder is due. Reminders are set about 20 weeks ahead, and opening the app adds more.

## For developers

No build step: GitHub Pages serves these files as they are.

| File | What it does |
| --- | --- |
| `app.js`, `app.css` | The screens, schedule and pay rules |
| `reader.js`, `lib/` | Reads a holiday list from a photo, PDF, Word or text file, on the phone. See `lib/LICENSES.txt` |
| `push.js`, `sw.js` | Keeps the reminders in step with the schedule, shows them, and opens the app offline |
| `reminders/` | The Cloudflare service. `npm install && npm test` there runs its tests |
