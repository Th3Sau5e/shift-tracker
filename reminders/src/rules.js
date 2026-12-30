// What the service accepts, and the words it sends.
const NAMES = ["Clock in", "Clock out for lunch", "Clock back in", "Clock out"], EVENTS = ["Your shift starts", "Lunch starts", "Lunch ends", "Your shift ends"];
const clock = m => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, "0")} ${m < 720 ? "AM" : "PM"}`;

const message = (title, body, app, tag) => ({ web_push: 8030, notification: { title, body, navigate: app, tag, lang: "en" } });
export const reminder = (a, app) => message(`${NAMES[a.i]} at ${clock(a.m)}`, `${EVENTS[a.i]} in 5 minutes. Use your computer.`, app, `punch-${a.at}`);
export const test = app => message("Reminders are working", "This is how your clock reminders will look.", app, "test");
export const refill = app => message("Open Work Tracker", "Open the app once so your clock reminders keep coming.", app, "refill");

/** Only the push services of real browsers, so this can't be used to send requests elsewhere. */
export const pushHost = url => { try { const u = new URL(url); return u.protocol === "https:" && !u.port && /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/.test(u.hostname); } catch { return false; } };

export const LATE = 4 * 60e3; // a reminder older than this no longer helps
export const LOW = 8;         // reminders left when the app asks to be opened

export function readPlan(o, now = Date.now()) {
  const s = o?.subscription, k = s?.keys, b = /^[\w-]+=*$/;
  if (!pushHost(s?.endpoint) || s.endpoint.length > 1000 || !b.test(k?.p256dh) || !b.test(k?.auth) || k.p256dh.length > 100 || k.auth.length > 40) return null;
  if (!Array.isArray(o.alerts) || o.alerts.length > 500) return null;
  const int = (v, a, z) => Number.isInteger(v) && v >= a && v <= z;
  if (!o.alerts.every(a => int(a?.at, 0, now + 400 * 864e5) && int(a.i, 0, 3) && int(a.m, 0, 1439))) return null;
  return { subscription: { endpoint: s.endpoint, keys: { p256dh: k.p256dh, auth: k.auth } }, sent: Number(o.sent) || 0,
    alerts: o.alerts.filter(a => a.at > now).map(({ at, i, m }) => ({ at, i, m })).sort((a, b) => a.at - b.at) };
}

/** Splits a list into what to send now, what is left, and drops what is too late. */
export const due = (alerts, now) => ({ send: alerts.filter(a => a.at <= now && a.at > now - LATE), left: alerts.filter(a => a.at > now) });
