importScripts('shared.js');
const mem = new Map(); let chain = Promise.resolve(), offP = null, reviewing = null, liveTok = 0, liveBusy = 0;
const get = k => chrome.storage.local.get(k), set = o => chrome.storage.local.set(o), KEY = f => 'a2:' + f, sleep = ms => new Promise(r => setTimeout(r, ms));
function ensureOff() {
  return offP = offP || (async () => {
    if ((await chrome.runtime.getContexts({contextTypes: ['OFFSCREEN_DOCUMENT']})).length) return;
    await chrome.offscreen.createDocument({url: 'offscreen.html', reasons: ['WORKERS'], justification: 'Run the Stockfish WebAssembly engine'});
  })().catch(e => { offP = null; throw e; });
}
const eng = req => chrome.runtime.sendMessage({t: 'engine', ...req});

// mpv: how many lines to search. sac: also run a second, targeted search over sacrifice candidates (Tal mode).
async function analyze({fen, ms, mpv = 3, sac = false, live = false, elo = null}) {
  const strength = Number.isFinite(elo) ? Math.max(250, Math.min(2500, Math.round(elo / 50) * 50)) : null;
  const k = KEY(fen) + (strength == null ? '' : ':elo' + strength), tok = live ? ++liveTok : 0;
  if (live) liveBusy++;
  try {
    let c = mem.get(fen) || (await get(k))[k];
    const mainOk = c && c.ms >= ms && (c.mpv || 0) >= mpv;
    if (mainOk && (!sac || c.sacDone || c.over)) { mem.set(fen, c); return c; }
    await ensureOff();
    const s = parseFen(fen); let r = mainOk ? c : null;
    if (!r) {
      r = await eng({fen, ms, mpv, elo: strength});
      if (!r || r.err || r.superseded) return r || {err: 'engine'};
      r.ms = r.partial ? 0 : ms; r.mpv = mpv;
    }
    if (sac && !r.over && r.lines.length && r.ms && !(live && tok !== liveTok)) {
      const cands = sacCandidates(s);
      if (cands.length) {
        const r2 = await eng({fen, ms: Math.round(ms * .6), mpv: Math.min(cands.length, 6), sm: cands, elo: strength});
        if (r2 && r2.lines && !r2.err && !r2.superseded && r2.lines.length) { r.sacLines = r2.lines; r.sacDone = !r2.partial; }
      } else { r.sacLines = []; r.sacDone = true; }
    }
    const pk = picksFor(s, r.lines, r.sacLines || []); r.picks = pk.picks; r.sacs = pk.sacs; r.leads = pk.leads;
    if (r.lines.length || r.over) { mem.set(fen, r); await set({[k]: r}); }
    return r;
  } finally { if (live) liveBusy--; }
}
function save(rec) {
  chain = chain.then(async () => {
    await set({['g:' + rec.id]: rec});
    const {gl = []} = await get('gl'), i = gl.findIndex(x => x.id == rec.id), e = {id: rec.id, t: rec.t, src: rec.src, n: rec.moves.length};
    i < 0 ? gl.push(e) : gl[i] = e; await set({gl});
  }).catch(() => {});
  return chain.then(() => ({ok: 1}));
}
// Fills in every position of a game that has no full analysis yet. Yields to live analysis so it never fights the board.
async function review(id, ms, mpv, quiet) {
  if (reviewing) return; reviewing = id;
  try {
    const g = (await get('g:' + id))['g:' + id]; if (!g) throw 0;
    for (let i = 0; i < g.fens.length; i++) {
      for (let k = 0; k < 6; k++) {
        while (liveBusy) await sleep(300);
        const r = await analyze({fen: g.fens[i], ms, mpv}); if (r.err) throw 0;
        if (r.ms >= ms || r.over) break;
      }
      if (!quiet) await set({prog: {id, i: i + 1, n: g.fens.length}});
    }
    if (!quiet) await set({prog: {id, i: g.fens.length, n: g.fens.length}});
  } catch (e) { if (!quiet) await set({prog: {id, err: 1}}); }
  reviewing = null;
}
chrome.runtime.onMessage.addListener((m, _, res) => {
  if (!['analyze', 'save', 'review'].includes(m.t)) return;
  (async () => {
    try {
      if (m.t == 'analyze') res(await analyze(m));
      else if (m.t == 'save') res(await save(m.rec));
      else { review(m.id, m.ms, m.mpv || 2, m.quiet); res({ok: 1}); }
    } catch (e) { res({err: 'engine'}); }
  })();
  return true;
});
