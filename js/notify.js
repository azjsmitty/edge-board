// Alerts on your phone. The phone hands this page an address for messages, the page locks it so only the site's own script can open it (push.mjs),
// and you send that locked code in. No account, no app, and nothing readable is stored anywhere public.
const REPO = 'https://github.com/azjsmitty/edge-board';
const b64u = b =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt());
const canPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isApple = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const asApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let PUSH = null;
async function pushInfo() {
  try {
    const j = await (
      await fetch('https://raw.githubusercontent.com/azjsmitty/edge-board/live/push.json', { cache: 'no-cache', signal: soon() })
    ).json();
    if (j.pk && Array.isArray(j.on)) PUSH = j;
  } catch (e) {}
  return PUSH;
}
const sub = async () => (await navigator.serviceWorker?.getRegistration?.())?.pushManager?.getSubscription?.() ?? null;
const fingerprint = async e =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(e)))]
    .map(x => x.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 12);
async function lockUp(o, pk) {
  // the same recipe webpush.mjs undoes
  const to = await crypto.subtle.importKey('raw', unb64u(pk), { name: 'ECDH', namedCurve: 'P-256' }, false, []),
    me = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']),
    bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: to }, me.privateKey, 256),
    k = await crypto.subtle.deriveKey(
      { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: new TextEncoder().encode('edge-board sign-up') },
      await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']),
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt'],
    ),
    iv = crypto.getRandomValues(new Uint8Array(12)),
    pub = new Uint8Array(await crypto.subtle.exportKey('raw', me.publicKey)),
    body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(o)))),
    all = new Uint8Array(77 + body.length);
  all.set(pub);
  all.set(iv, 65);
  all.set(body, 77);
  return 'edge1.' + b64u(all);
}
const pageAlerts = () =>
  `<h3 style="margin-top:20px">While this page is open</h3><p class="sm dim">It checks every 2 minutes and shows a note here when a live price turns good.</p><div class="acts"><button type="button" id="alhere"${st.al ? ' class="did"' : ''}>${st.al ? 'On. Turn off' : 'Turn on'}</button></div>`;
async function alertBox(code = '') {
  const draw_ = body => {
    $('dbody').innerHTML =
      `<h2>Alerts</h2><h3 style="margin-top:12px">On your phone, even when this is closed</h3>${body}${pageAlerts()}<div class="acts" style="margin-top:20px"><button type="button" data-shut>Close</button></div>`;
    $('alhere').onclick = () => {
      st.al = !st.al;
      save();
      if (st.al) alerts();
      else alerts();
      alertBox(code);
    };
  };
  const what =
    '<p class="sm">One message each morning with the best bets, and a note when a price turns good. Four notes a day at most, none at night.</p>';
  draw_(`${what}<p class="sm dim">Checking this phone.</p>`);
  if (!dlg.open) dlg.showModal();
  if (isApple() && !asApp())
    return draw_(
      `${what}<p class="sm" style="margin-top:8px"><b>iPhone needs one step first.</b> Apple only allows alerts from sites on your Home Screen.</p><ol class="steps"><li>In Safari, tap Share, then Add to Home Screen.</li><li>Open Edge board from its new icon.</li><li>Tap the bell again.</li></ol><p class="sm dim">It needs iOS 16.4 or later.</p>`,
    );
  if (!canPush())
    return draw_(
      `${what}<p class="sm" style="margin-top:8px">This browser can’t receive alerts. On a phone, open the site in Chrome or Safari itself, not inside another app.</p>`,
    );
  const [info, S] = await Promise.all([pushInfo(), sub()]);
  if (!dlg.open) return;
  if (!info)
    return draw_(
      `${what}<p class="sm" style="margin-top:8px">Phone alerts are not reachable right now. Try again in a few minutes.</p>`,
    );
  const on = S && info.on.includes(await fingerprint(S.endpoint));
  if (!!st.phone !== !!on) {
    st.phone = on;
    save();
    alerts();
  }
  if (on) {
    draw_(
      `${what}<p class="sm" style="margin-top:8px"><b class="tgt">This phone is connected.</b></p><div class="acts"><button type="button" id="aloff">Turn off on this phone</button></div>`,
    );
    $('aloff').onclick = async () => {
      await S.unsubscribe();
      st.phone = false;
      save();
      alerts();
      alertBox();
    };
    return;
  }
  if (S && !code) {
    const j = S.toJSON();
    code = await lockUp(
      {
        e: S.endpoint,
        p: j.keys.p256dh,
        a: j.keys.auth,
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
        at: Date.now(),
        w: {},
      },
      info.pk,
    );
  }
  if (code) {
    draw_(
      `<p class="sm"><b>One step left: send in this phone’s code.</b> It is locked, so nobody else can read it. You get a “Phone alerts are on” message within 10 minutes, or 30 overnight.</p><div class="acts"><a class="btn main" target="_blank" rel="noopener" href="${REPO}/issues/new?title=Phone%20alerts&body=${encodeURIComponent(code)}">Send with GitHub</a><button type="button" id="alcopy">Copy code</button></div><p class="sm dim" style="margin-top:8px">With GitHub, just press Submit. No GitHub account? Copy the code and send it to whoever runs this site.</p>`,
    );
    $('alcopy').onclick = async () => {
      try {
        await navigator.clipboard.writeText(code);
        $('alcopy').textContent = 'Copied';
      } catch (e) {
        $('alcopy').outerHTML = `<textarea readonly rows="4" aria-label="Code">${esc(code)}</textarea>`;
      }
    };
    return;
  }
  const no = Notification.permission === 'denied';
  draw_(
    `${what}${no ? '<p class="sm" style="margin-top:8px"><b>Notifications are blocked for this site.</b> Allow them in your browser or phone settings, then come back.</p>' : '<div class="acts"><button type="button" class="main" id="alon">Turn on phone alerts</button></div><p class="sm" id="alsay" role="status"></p>'}`,
  );
  if (no) return;
  $('alon').onclick = async () => {
    const say = t => $('alsay') && ($('alsay').textContent = t);
    try {
      if ((await Notification.requestPermission()) !== 'granted') return say('You need to allow notifications for this to work.');
      say('Connecting.');
      await navigator.serviceWorker.register('sw.js');
      const reg_ = await navigator.serviceWorker.ready;
      await reg_.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64u(info.pk) });
      alertBox();
    } catch (e) {
      say('That did not work in this browser. Try Chrome, or on an iPhone open it from the Home Screen icon.');
    }
  };
}
navigator.serviceWorker?.addEventListener?.('message', e => {
  const id = String(e.data?.go || '').slice(1);
  if (TAB[id]) show(id);
});
