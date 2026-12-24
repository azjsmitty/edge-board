// Checks the phone alerts' encryption against the standard's own worked example (RFC 8291, section 5), and the page's locked sign-up code.
import crypto from 'node:crypto';
import { b64, lock, open, realPush, signature, siteKey, un64 } from '../webpush.mjs';
let bad = 0;
const ck = (n, ok) => ok || (bad++, console.log('FAIL', n));
const e = crypto.createECDH('prime256v1');
e.setPrivateKey(un64('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'));
const p = 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4';
ck(
  'RFC 8291 example',
  b64(
    lock('When I grow up, I want to be a watermelon', p, 'BTBZMqHH6r4Tts7J_aSIgg', { e, salt: un64('DGv6ra1nlYgDCS1FRnbzlw') }),
  ) ===
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
);
const k = siteKey('0123456789abcdef0123456789abcdef');
ck(
  'the site key stays the same',
  b64(k.pub) === b64(siteKey('0123456789abcdef0123456789abcdef').pub) && b64(k.pub) !== b64(siteKey('x').pub),
);
// the page's side, with the same browser functions
globalThis.document = undefined;
const src = (await import('node:fs')).readFileSync(new URL('../js/notify.js', import.meta.url), 'utf8'),
  pick = (a, z) => src.slice(src.indexOf(a), src.indexOf(z)),
  lockUp = new Function(
    pick('const b64u', 'const canPush') + pick('async function lockUp', 'const pageAlerts') + 'return lockUp',
  )();
const sent = { e: 'https://web.push.apple.com/abc', p, a: 'x', tz: 'America/Denver', at: 1, w: {} },
  code = await lockUp(sent, b64(k.pub));
ck('a sign-up opens', /^edge1\.[\w-]{200,2000}$/.test(code) && JSON.stringify(open(k, code.slice(6))) === JSON.stringify(sent));
let no = 0;
try {
  open(siteKey('someone else'), code.slice(6));
} catch {
  no = 1;
}
ck('nobody else can open it', no);
ck(
  'only real push services',
  realPush('https://fcm.googleapis.com/fcm/send/x') &&
    realPush('https://web.push.apple.com/x') &&
    !realPush('https://evil.com/x') &&
    !realPush('http://fcm.googleapis.com/x') &&
    !realPush('https://fcm.googleapis.com.evil.com/x') &&
    !realPush('https://x@evil.com/fcm.googleapis.com'),
);
const [, t, s] = signature(k, sent.e, 'https://example.com/').match(/t=([\w-]+\.[\w-]+)\.([\w-]+), k=/),
  pub = crypto.createPublicKey({
    key: { kty: 'EC', crv: 'P-256', x: b64(k.pub.subarray(1, 33)), y: b64(k.pub.subarray(33)) },
    format: 'jwk',
  });
ck(
  'signature',
  crypto.verify('sha256', Buffer.from(t), { key: pub, dsaEncoding: 'ieee-p1363' }, un64(s)) &&
    JSON.parse(un64(t.split('.')[1])).aud === 'https://web.push.apple.com',
);
console.log(bad ? 'FAILED ' + bad : 'ALL PASS phone alerts');
process.exit(bad ? 1 : 0);
