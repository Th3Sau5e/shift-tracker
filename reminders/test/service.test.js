// Runs the real service on this computer, with a stand-in for Apple's push service.
import assert from "node:assert/strict";
import test from "node:test";
import { createTestHarness } from "wrangler";
import { b64 } from "../src/push.js";

test("saves a plan, sends at the right moment and forgets", async () => {
  const got = []; let answer = 201;
  const real = globalThis.fetch;
  // What the service sends out goes through this computer's fetch.
  globalThis.fetch = async (input, init) => {
    const r = new Request(input, init);
    if (new URL(r.url).hostname !== "web.push.apple.com") return real(input, init);
    got.push({ url: r.url, at: Date.now(), auth: r.headers.get("authorization"), size: (await r.arrayBuffer()).byteLength });
    return new Response(null, { status: answer });
  };
  const server = createTestHarness({ workers: [{ configPath: "./wrangler.jsonc" }] });
  await server.listen();
  const call = async (path, method = "GET", body) => { const r = await server.fetch(path, { method, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json(), cors: r.headers.get("access-control-allow-origin") }; };
  const until = async f => { for (let i = 0; i < 80 && !f(); i++) await new Promise(r => setTimeout(r, 100)); return f(); };
  try {
    const k = await call("/key");
    assert.equal(k.cors, "https://th3sau5e.github.io"); assert.equal((await call("/key")).body.key, k.body.key);
    const p = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    const subscription = { endpoint: "https://web.push.apple.com/abc", keys: { p256dh: b64(await crypto.subtle.exportKey("raw", p.publicKey)), auth: b64(new Uint8Array(16)) } };
    const phone = "/phone/" + "a".repeat(48), t = Date.now(), far = Array.from({ length: 20 }, (_, n) => ({ at: t + 864e5 + n, i: 0, m: 480 }));
    assert.equal((await call(phone + "/test", "POST")).status, 404);
    assert.equal((await call("/phone/keys", "DELETE")).status, 404);
    assert.equal((await call(phone, "PUT", { subscription: { ...subscription, endpoint: "https://evil.test/" }, alerts: [] })).status, 400);
    assert.deepEqual((await call(phone, "PUT", { subscription, sent: 2, alerts: [{ at: t + 1500, i: 1, m: 690 }, ...far] })).body, { ok: true, count: 21 });
    assert.equal((await call(phone, "PUT", { subscription, sent: 1, alerts: [] })).body.count, 21, "an older plan is ignored");
    assert.ok(await until(() => got.length === 1)); assert.equal(got[0].url, "https://web.push.apple.com/abc"); assert.ok(got[0].at - t >= 1490 && got[0].at - t < 3500, String(got[0].at - t)); assert.match(got[0].auth, /^vapid t=/);
    // Changing the schedule moves the reminder. The last few also ask the person to open the app.
    await call(phone, "PUT", { subscription, sent: 3, alerts: [{ at: Date.now() + 500, i: 0, m: 480 }, far[0]] });
    assert.ok(await until(() => got.length === 3));
    answer = 410; await call(phone + "/test", "POST");
    assert.ok(await until(() => got.length === 4));
    await new Promise(r => setTimeout(r, 200));
    assert.equal((await call(phone + "/test", "POST")).status, 404, "a phone without the app is forgotten");
  } finally { globalThis.fetch = real; await server.close(); }
});
