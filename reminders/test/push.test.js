import assert from "node:assert/strict";
import test from "node:test";
import { authorization, b64, encrypt, newSigner, unb64 } from "../src/push.js";
import { due, pushHost, readPlan, reminder } from "../src/rules.js";

test("matches the worked example in RFC 8291", async () => {
  const pub = unb64("BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8");
  const jwk = { kty: "EC", crv: "P-256", x: b64(pub.slice(1, 33)), y: b64(pub.slice(33)), d: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw" };
  const a = { name: "ECDH", namedCurve: "P-256" }, { d, ...open } = jwk;
  const pair = { privateKey: await crypto.subtle.importKey("jwk", jwk, a, true, ["deriveBits"]), publicKey: await crypto.subtle.importKey("jwk", open, a, true, []) };
  const out = await encrypt("When I grow up, I want to be a watermelon", {
    p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", auth: "BTBZMqHH6r4Tts7J_aSIgg",
  }, unb64("DGv6ra1nlYgDCS1FRnbzlw"), pair);
  assert.equal(b64(out), "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN");
});

test("signs for the push service it sends to", async () => {
  const s = await newSigner(), [, t, k] = /^vapid t=(.+), k=(.+)$/.exec(await authorization("https://web.push.apple.com/abc", s, "https://example.com/"));
  const [h, p, sig] = t.split("."), claims = JSON.parse(Buffer.from(p, "base64url"));
  assert.equal(claims.aud, "https://web.push.apple.com"); assert.ok(claims.exp * 1000 < Date.now() + 864e5);
  const key = await crypto.subtle.importKey("raw", unb64(k), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  assert.ok(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, unb64(sig), new TextEncoder().encode(`${h}.${p}`)));
});

test("accepts only real push services and sensible plans", () => {
  assert.ok(pushHost("https://web.push.apple.com/x"));
  for (const u of ["http://web.push.apple.com/x", "https://push.apple.com.evil.test/", "https://evilpush.apple.com.test", "https://127.0.0.1/", "x"]) assert.ok(!pushHost(u), u);
  const s = { endpoint: "https://web.push.apple.com/x", keys: { p256dh: "BC", auth: "BT" } };
  assert.deepEqual(readPlan({ subscription: s, alerts: [{ at: 50, i: 0, m: 1 }, { at: 300, i: 1, m: 690 }, { at: 200, i: 0, m: 480 }] }, 100).alerts.map(a => a.at), [200, 300]);
  assert.equal(readPlan({ subscription: s, alerts: [{ at: 200, i: 4, m: 1 }] }, 100), null);
  assert.equal(readPlan(null), null);
});

test("words and timing", () => {
  const n = reminder({ at: 1, i: 1, m: 690 }, "https://a.test/").notification;
  assert.equal(n.title, "Clock out for lunch at 11:30 AM"); assert.equal(n.body, "Lunch starts in 5 minutes. Use your computer.");
  const now = 1e9, r = due([{ at: now - 3e5 }, { at: now - 1000 }, { at: now + 1 }], now);
  assert.equal(r.send.length, 1); assert.equal(r.left.length, 1);
});
