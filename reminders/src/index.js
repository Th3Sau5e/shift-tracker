// Sends Work Tracker's clock reminders to your phone at the right minute.
// It holds the alert times and the address your phone gave for notifications. No pay, names or places.
import { DurableObject } from "cloudflare:workers";
import { newSigner, send } from "./push.js";
import { LOW, due, readPlan, refill, reminder, test } from "./rules.js";

export class Phone extends DurableObject {
  /** The signing key lives in one object of its own, named "keys". */
  async signer() {
    let s = await this.ctx.storage.get("signer");
    if (!s) { s = await newSigner(); await this.ctx.storage.put("signer", s); }
    return s;
  }
  keys() { return this.env.PHONE.get(this.env.PHONE.idFromName("keys")).signer(); }

  async save(plan) {
    const old = await this.ctx.storage.get("plan");
    if (old && old.sent > plan.sent) return old.alerts.length; // an older copy that arrived late
    await this.ctx.storage.put("plan", { ...plan, test: old?.test });
    await this.next();
    return plan.alerts.length;
  }
  async test() {
    const p = await this.ctx.storage.get("plan");
    if (!p) return false;
    await this.ctx.storage.put("plan", { ...p, test: Date.now() + 5000 });
    await this.next();
    return true;
  }
  async forget() { await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); }

  async next() {
    const p = await this.ctx.storage.get("plan"), at = Math.min(p?.alerts[0]?.at ?? Infinity, p?.test ?? Infinity);
    if (at < Infinity) await this.ctx.storage.setAlarm(Math.max(at, Date.now())); else await this.ctx.storage.deleteAlarm();
  }

  async alarm() {
    const p = await this.ctx.storage.get("plan");
    if (!p) return;
    const now = Date.now(), app = this.env.APP_URL, { send: list, left } = due(p.alerts, now), out = list.map(a => [reminder(a, app), a]);
    if (p.test && p.test <= now) { out.push([test(app), null]); p.test = undefined; }
    if (list.length && left.length <= LOW && !p.asked) { out.push([refill(app), null]); p.asked = true; }
    const signer = out.length ? await this.keys() : null, again = [];
    for (const [message, alert] of out) {
      let status = 0;
      try { status = (await send(p.subscription, message, signer, app)).status; } catch (e) { console.error("Could not reach the push service", e.message); }
      if (status === 404 || status === 410) return this.forget(); // the app was removed from the phone
      if (status >= 200 && status < 300) continue;
      console.error("The push service answered", status);
      if (alert && (status === 0 || status === 429 || status >= 500)) again.push(alert);
    }
    // A newer plan may have been saved while sending. It wins.
    const current = await this.ctx.storage.get("plan");
    if (current && current.sent === p.sent) await this.ctx.storage.put("plan", { ...p, test: p.test ?? (current.test > now ? current.test : undefined), alerts: [...again, ...left] });
    await this.next();
    if (again.length) await this.ctx.storage.setAlarm(Date.now() + 20e3);
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), origin = new URL(env.APP_URL).origin;
    const headers = { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "GET, PUT, POST, DELETE", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400", Vary: "Origin" };
    const reply = (status, body) => Response.json(body, { status, headers });
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (req.method === "GET" && url.pathname === "/key") return reply(200, { service: "work-tracker-reminders", key: (await env.PHONE.get(env.PHONE.idFromName("keys")).signer()).publicKey });
    if (req.method === "GET" && url.pathname === "/") return new Response("Your reminder service is running. Copy this page's address and paste it in Work Tracker, under Alerts.", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
    // The id is a long random secret made by the app, so only that phone can change its own reminders.
    const m = /^\/phone\/([\w-]{32,64})(\/test)?$/.exec(url.pathname);
    if (!m) return reply(404, { error: "Not found" });
    const phone = env.PHONE.get(env.PHONE.idFromName("phone:" + m[1]));
    if (req.method === "POST" && m[2]) return (await phone.test()) ? reply(200, { ok: true }) : reply(404, { error: "Unknown phone" });
    if (req.method === "DELETE" && !m[2]) { await phone.forget(); return reply(200, { ok: true }); }
    if (req.method !== "PUT" || m[2]) return reply(405, { error: "Not allowed" });
    const text = await req.text();
    if (text.length > 60000) return reply(413, { error: "Too long" });
    let plan = null;
    try { plan = readPlan(JSON.parse(text)); } catch { }
    return plan ? reply(200, { ok: true, count: await phone.save(plan) }) : reply(400, { error: "Not a valid plan" });
  },
};
