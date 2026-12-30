// Web Push with nothing but WebCrypto: payload encryption (RFC 8291) and the sender's signature (RFC 8292).
const enc = new TextEncoder();
export const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const join = (...a) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { out.set(x, i); i += x.length; } return out; };
const EC = { name: "ECDH", namedCurve: "P-256" };

const hkdf = async (salt, ikm, info, length) => new Uint8Array(await crypto.subtle.deriveBits(
  { name: "HKDF", hash: "SHA-256", salt, info }, await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]), length * 8));

/** Encrypts text for one phone. `salt` and `pair` are set only by the tests. */
export async function encrypt(text, keys, salt = crypto.getRandomValues(new Uint8Array(16)), pair) {
  pair ??= await crypto.subtle.generateKey(EC, true, ["deriveBits"]);
  const phone = unb64(keys.p256dh), mine = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: await crypto.subtle.importKey("raw", phone, EC, false, []) }, pair.privateKey, 256));
  const ikm = await hkdf(unb64(keys.auth), shared, join(enc.encode("WebPush: info\0"), phone, mine), 32);
  const key = await crypto.subtle.importKey("raw", await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["encrypt"]);
  const iv = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, join(enc.encode(text), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, mine.length]), mine, body);
}

/** Makes the sender's own key pair. It is made once, on the first visit, and never leaves the service. */
export async function newSigner() {
  const p = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  return { jwk: await crypto.subtle.exportKey("jwk", p.privateKey), publicKey: b64(await crypto.subtle.exportKey("raw", p.publicKey)) };
}

export async function authorization(endpoint, signer, contact, now = Date.now()) {
  const part = o => b64(enc.encode(JSON.stringify(o)));
  const head = part({ typ: "JWT", alg: "ES256" }) + "." + part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: contact });
  const key = await crypto.subtle.importKey("jwk", signer.jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  return `vapid t=${head}.${b64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(head)))}, k=${signer.publicKey}`;
}

export const send = async (sub, message, signer, contact) => fetch(sub.endpoint, {
  method: "POST",
  headers: { "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "600", Urgency: "high", Authorization: await authorization(sub.endpoint, signer, contact) },
  body: await encrypt(JSON.stringify(message), sub.keys),
});
