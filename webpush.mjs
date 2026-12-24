// Web push with nothing installed: the standard encryption (RFC 8291), the sender's signature (RFC 8292), and the site's own key.
import crypto from 'node:crypto';
export const b64 = b => Buffer.from(b).toString('base64url');
export const un64 = s => Buffer.from(String(s), 'base64url');
const hkdf = (key, salt, info, n) => Buffer.from(crypto.hkdfSync('sha256', key, salt, info, n));
const N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
// The site's private key is worked out from the odds key GitHub already keeps secret, so there is no second secret to look after.
// It cannot be turned back into the odds key.
export function siteKey(secret) {
  const seed = hkdf(Buffer.from(secret), Buffer.from('edge-board'), Buffer.from('phone alerts v1'), 48),
    d = Buffer.from(((BigInt('0x' + seed.toString('hex')) % (N - 1n)) + 1n).toString(16).padStart(64, '0'), 'hex'),
    e = crypto.createECDH('prime256v1');
  e.setPrivateKey(d);
  return { d, pub: e.getPublicKey(), ecdh: e };
}
// What the page sent: its public key (65 bytes), 12 bytes of salt, then the locked text
export function open(key, blob) {
  const b = un64(blob),
    from = b.subarray(0, 65),
    iv = b.subarray(65, 77),
    body = b.subarray(77, -16),
    k = hkdf(key.ecdh.computeSecret(from), Buffer.alloc(0), Buffer.from('edge-board sign-up'), 32),
    c = crypto.createDecipheriv('aes-256-gcm', k, iv);
  c.setAuthTag(b.subarray(-16));
  return JSON.parse(Buffer.concat([c.update(body), c.final()]).toString('utf8'));
}
export function lock(text, p256dh, auth, given = {}) {
  const ua = un64(p256dh),
    e = given.e || crypto.createECDH('prime256v1');
  if (!given.e) e.generateKeys();
  const salt = given.salt || crypto.randomBytes(16),
    me = e.getPublicKey(),
    ikm = hkdf(e.computeSecret(ua), un64(auth), Buffer.concat([Buffer.from('WebPush: info\0'), ua, me]), 32),
    k = hkdf(ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16),
    iv = hkdf(ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12),
    c = crypto.createCipheriv('aes-128-gcm', k, iv),
    size = Buffer.alloc(4);
  size.writeUInt32BE(4096);
  return Buffer.concat([
    salt,
    size,
    Buffer.from([me.length]),
    me,
    c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])),
    c.final(),
    c.getAuthTag(),
  ]);
}
export function signature(key, endpoint, site, now = Date.now()) {
  const x = b64(key.pub.subarray(1, 33)),
    y = b64(key.pub.subarray(33)),
    pk = crypto.createPrivateKey({ key: { kty: 'EC', crv: 'P-256', d: b64(key.d), x, y }, format: 'jwk' }),
    body = [
      { typ: 'JWT', alg: 'ES256' },
      { aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: site },
    ]
      .map(o => b64(JSON.stringify(o)))
      .join('.');
  return `vapid t=${body}.${b64(crypto.sign('sha256', Buffer.from(body), { key: pk, dsaEncoding: 'ieee-p1363' }))}, k=${b64(key.pub)}`;
}
// Only the push services browsers really use, so a made-up address can never make this call anywhere else
export const realPush = u => {
  try {
    const { protocol, hostname: h, port } = new URL(u);
    return (
      protocol === 'https:' &&
      !port &&
      (h === 'fcm.googleapis.com' ||
        h === 'updates.push.services.mozilla.com' ||
        h.endsWith('.push.apple.com') ||
        h.endsWith('.notify.windows.com'))
    );
  } catch {
    return false;
  }
};
export async function send(key, sub, msg, site) {
  const r = await fetch(sub.e, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    headers: {
      TTL: '7200',
      Urgency: 'normal',
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      Authorization: signature(key, sub.e, site),
    },
    body: lock(JSON.stringify(msg), sub.p, sub.a),
  });
  return r.status;
}
