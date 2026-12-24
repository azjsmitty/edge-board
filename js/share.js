// Pictures to share.
// ---- Share a bet or the top 10 as an image ----
let shot = null;
async function picture(L, title) {
  try {
    await Promise.all(
      ['800 60px "Barlow Semi Condensed"', '600 40px Barlow', '400 34px Barlow'].map(f => document.fonts.load(f)),
    );
  } catch (e) {}
  const one = L.length === 1,
    W_ = 1080,
    F = '"Barlow Semi Condensed","Arial Narrow",Arial,sans-serif',
    T = 'Barlow,"Helvetica Neue",Arial,sans-serif',
    c = document.createElement('canvas'),
    x = c.getContext('2d'),
    wrap = (t, w) => {
      const o = [];
      let l = '';
      for (const q of t.split(' ')) {
        const n = l ? l + ' ' + q : q;
        if (x.measureText(n).width > w && l) {
          o.push(l);
          l = q;
        } else l = n;
      }
      return [...o, l];
    };
  x.font = `${one ? 800 : 700} ${one ? 92 : 40}px ${one ? F : T}`;
  const rows_ = L.map(b => wrap(longName(b), one ? 940 : 640)),
    RH = r => 74 + r.length * 46,
    H = one ? 1080 : 330 + rows_.reduce((s, r) => s + RH(r), 0) + 170;
  c.width = W_;
  c.height = H;
  const t = (s, X, Y, f, col, al = 'left') => {
      x.font = f;
      x.fillStyle = col;
      x.textAlign = al;
      x.fillText(s, X, Y);
    },
    px = b => (b.kal || b.kp ? cents(b.cents) : sg(b.odds)),
    bk = b => (b.kal || b.kp ? 'Kalshi' : D.books[b.book]),
    gd = b =>
      b.kp
        ? `Good at ${orBetter(b.q, true)} or better`
        : b.kal
          ? `Good at ${kmax(b)}¢ or lower`
          : `Good at ${sg(need(b))} or better`;
  x.fillStyle = '#fff';
  x.fillRect(0, 0, W_, H);
  x.fillStyle = '#0b6b3a';
  x.fillRect(0, 0, W_, 150);
  t('Edge board', 70, 98, `800 62px ${F}`, '#fff');
  t(title, 1010, 96, `600 36px ${T}`, '#fff', 'right');
  if (one) {
    const b = L[0],
      g = b.g,
      A = team(g.sp, g.an),
      B = team(g.sp, g.hn);
    let X = 70;
    for (const m of [A, B]) {
      x.fillStyle = m.c;
      x.fillRect(X, 215, 130, 76);
      t(m.ab, X + 65, 268, `700 42px ${F}`, '#fff', 'center');
      X += 150;
    }
    x.font = `500 36px ${T}`;
    const ml = wrap(match(g), 620);
    ml.slice(0, 2).forEach((l, i) => t(l, 390, ml.length > 1 ? 243 + i * 44 : 265, `500 36px ${T}`, '#4a5a53'));
    rows_[0].slice(0, 3).forEach((l, i) => t(l, 70, 415 + i * 92, `800 92px ${F}`, '#10201a'));
    const y = 415 + Math.min(3, rows_[0].length) * 92;
    t(px(b), 70, y + 50, `800 110px ${F}`, '#0b6b3a');
    const w = x.measureText(px(b)).width;
    t('at ' + bk(b), 100 + w, y + 46, `500 46px ${T}`, '#10201a');
    t(gd(b), 70, y + 130, `700 42px ${T}`, '#0b6b3a');
    t(`Wins about ${Math.round(b.q * 100)}%. ${when(g)}`, 70, y + 190, `400 38px ${T}`, '#4a5a53');
  } else {
    t(
      st.who === 'fan' ? 'FanDuel top bets' : st.who === 'kalshi' ? 'Kalshi top bets' : 'Top bets',
      70,
      262,
      `800 76px ${F}`,
      '#10201a',
    );
    let y = 310;
    L.forEach((b, i) => {
      const r = rows_[i],
        h = RH(r);
      x.fillStyle = '#d5ddd9';
      x.fillRect(70, y, 940, 2);
      t(i + 1, 70, y + 56, `800 48px ${F}`, '#0b6b3a');
      r.forEach((l, j) => t(l, 145, y + 54 + j * 46, `700 40px ${T}`, '#10201a'));
      t(`${match(b.g)}. ${gd(b)}`, 145, y + 54 + r.length * 46 - 4, `500 30px ${T}`, '#4a5a53');
      t(px(b), 1010, y + 56, `800 48px ${F}`, '#10201a', 'right');
      t(bk(b), 1010, y + 98, `400 30px ${T}`, '#4a5a53', 'right');
      y += h;
    });
  }
  t('Prices move, so check your app. No bet is safe. 21+', 70, H - 84, `400 30px ${T}`, '#4a5a53');
  t('azjsmitty.github.io/edge-board', 70, H - 40, `600 30px ${T}`, '#0b6b3a');
  return new Promise(r => c.toBlob(r, 'image/png'));
}
async function share(L, title) {
  if (!L.length) return;
  const blob = await picture(L, title);
  if (shot) URL.revokeObjectURL(shot.u);
  shot = {
    u: URL.createObjectURL(blob),
    f: new File([blob], L.length === 1 ? 'edge-board-pick.png' : 'edge-board-top-bets.png', { type: 'image/png' }),
  };
  const can = !!navigator.canShare?.({ files: [shot.f] });
  $('dbody').innerHTML =
    `<h2>Share</h2><img src="${shot.u}" alt="${esc(L.map(longName).join('. '))}"><div class="acts">${can ? '<button type="button" class="main" id="sgo">Send image</button>' : ''}<a class="btn" href="${shot.u}" download="${shot.f.name}">Save image</a><button type="button" data-shut>Close</button></div><p class="sm dim" style="margin-top:10px">On a phone you can also press and hold the image.</p>`;
  dlg.showModal();
  if (can) $('sgo').onclick = () => navigator.share({ files: [shot.f] }).catch(() => {});
}
