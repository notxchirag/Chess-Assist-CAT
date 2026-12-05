const $ = s => document.querySelector(s), P = {K:'♚',Q:'♛',R:'♜',B:'♝',N:'♞',P:'♟'}, get = k => chrome.storage.local.get(k), AK = f => 'a2:' + f;
let animKey = '', G = null, ply = 0, flip = false, mode = 'tal', AN = {}, timer = null;
get(['mode', 'think']).then(r => { if (r.mode) mode = r.mode; if (r.think) { $('#ms').value = r.think; $('#mt').textContent = (+r.think).toFixed(1) + 's'; } modes(); });
function modes() { document.querySelectorAll('.modes button').forEach(b => { b.classList.toggle('on', b.dataset.m == mode); b.onclick = () => { mode = b.dataset.m; chrome.storage.local.set({mode}); modes(); draw(); }; }); }
async function list(sel) {
  const {gl = []} = await get('gl'); gl.sort((a, b) => b.t - a.t);
  $('#gs').innerHTML = gl.map(g => `<option value="${g.id}">${g.src} · ${new Date(g.t).toLocaleString([], {month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'})} · ${g.n} moves</option>`).join('');
  $('#none').style.display = gl.length ? 'none' : 'block'; $('#main').style.display = gl.length ? 'block' : 'none';
  if (gl.length) { if (sel) $('#gs').value = sel; open($('#gs').value); } else G = null;
}
async function open(id) { G = (await get('g:' + id))['g:' + id]; if (!G) return; flip = !!G.flip; ply = 0; await load(); draw(); }
async function load() {
  const s = await get(G.fens.map(AK)); AN = {};
  G.fens.forEach(f => { if (s[AK(f)]) AN[f] = s[AK(f)]; });
}
function draw() {
  if (!G) return;
  const fen = G.fens[ply], b = parseFen(fen).b, last = ply ? G.moves[ply - 1].uci : '', a = AN[fen];
  let h = '';
  const cur = ply ? cls(AN[G.fens[ply - 1]], AN[fen], G.moves[ply - 1].uci, G.fens[ply - 1].split(' ')[1] == 'w') : null;
  // Brilliant / Great get an animated badge. Play it once per move viewed, not on every refresh of the popup.
  let fx = false; if (cur) { const k = G.id + ':' + ply; fx = animKey != k && (cur.n == 'brilliant' || cur.n == 'great'); animKey = k; }
  const SPK = {brilliant: [[-17,-15,0],[17,-13,.06],[-19,11,.12],[15,17,.04],[1,-22,.1]], great: [[-16,-14,0],[16,14,.08],[-14,15,.04]]};
  const fxBadge = () => `<span class="bg${fx ? ' anim ' + cur.n : ''}" style="--c:${BGC[cur.n]}">${badge(cur.n, 20)}${fx ? SPK[cur.n].map(([x, y, d]) => `<i class="sk" style="--x:${x}px;--y:${y}px;--d:${d}s"></i>`).join('') : ''}</span>`;
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const F = flip ? 7 - f : f, R = flip ? r : 7 - r, s = FILES[F] + (R + 1), p = b[sqi(s)];
    h += `<div class="sq ${(F + R) % 2 ? 'l' : 'd'} ${s == last.slice(0, 2) || s == last.slice(2, 4) ? 'last' : ''} ${fx && s == last.slice(2, 4) ? 'flash' : ''}" ${fx && s == last.slice(2, 4) ? `style="--c:${BGC[cur.n]}"` : ''}>${p ? `<span class="pc ${isW(p) ? 'w' : 'b'}">${P[p.toUpperCase()]}</span>` : ''}${cur && last && s == last.slice(2, 4) ? fxBadge() : ''}</div>`;
  }
  $('#board').innerHTML = h + `<svg class="ov" viewBox="0 0 8 8">${FXDEFS}${arrows(a, mode, flip)}${cur && cur.n == 'brilliant' && last ? brilliantArrow(last, flip) : ''}</svg>`;
  // evaluation bar (white at the bottom, or at the top when the board is flipped)
  const hasA = a && a.lines && a.lines.length, bar = $('#bar'), lab = $('#barl'), wl = hasA && a.cp >= 0;
  bar.style.flexDirection = flip ? 'column' : 'column-reverse'; $('#barw').style.height = (hasA ? barPct(a.cp) : 50) + '%';
  lab.textContent = hasA ? fmt(a.cp).replace('+', '') : ''; lab.style.color = wl ? '#1a1c22' : '#e8eaf0';
  lab.style.top = lab.style.bottom = 'auto'; lab.style[(wl !== flip) ? 'bottom' : 'top'] = '4px';
  // move explainer: what was just played, then why the suggested move is good
  let ex = '';
  try {
    if (ply) {
      const mv = G.moves[ply - 1], w = G.fens[ply - 1].split(' ')[1] == 'w';
      if (cur) ex += `<div class="exh">${badge(cur.n, 18)}<span>${mv.san} · ${CL[cur.n]}</span></div>` + explainPlayed(AN[G.fens[ply - 1]], a, mv, w, cur, parseFen(G.fens[ply - 1]), parseFen(fen)).map(x => `<p>${x}</p>`).join('');
      else ex += `<div class="exh"><span>${mv.san}</span></div><p class="mu">Not analyzed yet. Press “Analyze game” to fill it in.</p>`;
    }
    const pk0 = a && a.picks && a.picks[mode], l0 = hasA && (findLine(a, pk0) || a.lines[0]);
    if (l0) { const d = describeMove(parseFen(fen), l0, l0.uci == a.lines[0].uci ? a.lines[1] : null); ex += (ex ? '<hr>' : '') + `<div class="exh"><span>Suggested: <b style="color:#3ddc84">${l0.san}</b></span></div>` + d.facts.map(x => `<p>${x}</p>`).join('') + (d.evalText ? `<p class="mu">${d.evalText}</p>` : ''); }
    else if (!ex) ex = '<p class="mu">Not analyzed yet.</p>';
  } catch (e) { ex = ''; }
  $('#ex').innerHTML = ex;
  const pk = a && a.picks && a.picks[mode], pl = findLine(a, pk) || (a && a.lines && a.lines[0]), sz = pl && a.sacs && a.sacs[pl.uci] || 0, ld = pl && a.leads && a.leads[pl.uci];
  $('#ev').innerHTML = a && a.lines.length ? `<span class="chip ${a.cp > 0 ? 'pos' : a.cp < 0 ? 'neg' : ''}">${fmt(a.cp)}</span><b style="color:#3ddc84">${pl.san}</b>${sz >= 2 ? `<span class="chip sac">&#9822; −${sz}</span>` : ld ? `<span class="chip sac">&#9822; sets up −${ld.size}</span>` : ''}` : '<span style="color:#9aa1b2">not analyzed</span>';
  let m = '';
  G.moves.forEach((mv, i) => {
    if (i % 2 == 0) m += `<span class="n">${i / 2 + 1}.</span>`;
    const c = cls(AN[G.fens[i]], AN[G.fens[i + 1]], mv.uci, G.fens[i].split(' ')[1] == 'w'), t = c && c.n;
    m += `<span data-p="${i + 1}" class="${ply == i + 1 ? 'cur' : ''}">${mv.san}${t ? `<b class="tag">${badge(t, 14)}</b>` : ''}</span>`;
  });
  $('#mv').innerHTML = m;
  const n = G.fens.length, pts = G.fens.map((f, i) => AN[f] ? [n > 1 ? i / (n - 1) * 300 : 0, 50 - wpc(AN[f].cp) * .5] : null).filter(Boolean);
  $('#gr').innerHTML = pts.length > 1 ? `<line x1="0" x2="300" y1="25" y2="25" stroke="#333"/><polygon points="${pts[0][0]},25 ${pts.map(p => p.join(',')).join(' ')} ${pts[pts.length - 1][0]},25" fill="#3ddc8422"/><polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="#3ddc84" stroke-width="1.6" vector-effect="non-scaling-stroke"/><line x1="${n > 1 ? ply / (n - 1) * 300 : 0}" x2="${n > 1 ? ply / (n - 1) * 300 : 0}" y1="0" y2="50" stroke="#fff6" vector-effect="non-scaling-stroke"/>` : '';
}
const go = p => { if (G) { ply = Math.max(0, Math.min(G.fens.length - 1, p)); draw(); } };
$('#gs').onchange = () => open($('#gs').value);
$('#mv').onclick = e => { const p = e.target.closest('[data-p]'); if (p) go(+p.dataset.p); };
$('#gr').onclick = e => { const r = e.currentTarget.getBoundingClientRect(); go(Math.round((e.clientX - r.left) / r.width * (G.fens.length - 1))); };
$('#b0').onclick = () => go(0); $('#b1').onclick = () => go(ply - 1); $('#b2').onclick = () => go(ply + 1); $('#b3').onclick = () => go(1e9);
$('#fl').onclick = () => { flip = !flip; draw(); };
document.onkeydown = e => { if (e.key == 'ArrowLeft') go(ply - 1); if (e.key == 'ArrowRight') go(ply + 1); };
$('#ms').oninput = () => { $('#mt').textContent = (+$('#ms').value).toFixed(1) + 's'; };
$('#del').onclick = async () => {
  if (!G || !confirm('Delete this game?')) return;
  const {gl = []} = await get('gl'); await chrome.storage.local.set({gl: gl.filter(x => x.id != G.id)}); await chrome.storage.local.remove('g:' + G.id); list();
};
$('#an').onclick = () => { if (G) { $('#pt').textContent = 'starting…'; chrome.runtime.sendMessage({t: 'review', id: G.id, ms: Math.round(+$('#ms').value * 1000), mpv: 5}); } };
chrome.storage.onChanged.addListener(ch => {  // live progress while the background analyzes
  if (ch.prog && G && ch.prog.newValue && ch.prog.newValue.id == G.id) {
    const p = ch.prog.newValue; $('#pt').textContent = p.err ? 'engine not loaded (see README)' : p.i == p.n ? 'done' : `${p.i}/${p.n}`; $('#pg').style.width = p.err ? 0 : p.i / p.n * 100 + '%';
  }
  if (G && Object.keys(ch).some(k => k.startsWith('a2:'))) { clearTimeout(timer); timer = setTimeout(async () => { await load(); draw(); }, 400); }
});
modes(); list();
