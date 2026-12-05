// Hosts the Stockfish 19 WebAssembly engine in a Web Worker. Swap in 'stockfish-19-single.js' (99 MB, stronger) if you like.
const ENGINE = 'engine/stockfish-19-lite-single.js';
let w = null, ready = null, cur = null, pend = null;

function fail(why) { ready = null; w = null; for (const r of [cur, pend]) r && r.res({err: why}); cur = pend = null; }
function init() {
  if (ready) return ready;
  return ready = new Promise((ok, no) => {
    try { w = new Worker(ENGINE); } catch (e) { return no(e); }
    w.onerror = e => { no(e); fail('engine'); };
    w.onmessage = ev => {
      const l = typeof ev.data == 'string' ? ev.data : '';
      if (l == 'uciok') { w.postMessage('setoption name Hash value 64'); w.postMessage('isready'); }
      else if (l == 'readyok') ok();
      else onLine(l);
    };
    w.postMessage('uci');
  });
}
function start(req) {
  cur = req; req.raw = {};
  const skill = Number.isFinite(req.elo) ? Math.max(0, Math.min(20, Math.round((req.elo - 250) / 2250 * 20))) : 20;
  w.postMessage('setoption name Skill Level value ' + skill);
  w.postMessage('setoption name MultiPV value ' + req.mpv);
  w.postMessage('position fen ' + req.fen);
  w.postMessage('go movetime ' + req.ms + (req.sm && req.sm.length ? ' searchmoves ' + req.sm.join(' ') : ''));  // searchmoves must come last
}
function onLine(l) {
  if (!cur) return;
  const sc = / score (cp|mate) (-?\d+)/.exec(l), white = parseFen(cur.fen).t == 'w' ? 1 : -1;
  if (l.startsWith('info') && sc && !/bound/.test(l)) {
    const n = +sc[2], stm = sc[1] == 'cp' ? n : n > 0 ? 10000 - n : -(10000 + n), m = / depth (\d+).* multipv (\d+).* pv (.+)$/.exec(l);
    if (m) cur.raw[m[2]] = {cp: stm * white, depth: +m[1], pv: m[3].trim().split(' ')};
    else cur.term = stm * white;  // depth 0: checkmate / stalemate
  } else if (l.startsWith('bestmove')) {
    const req = cur, L = Object.keys(req.raw).map(Number).sort((a, b) => a - b).map(k => req.raw[k]);
    cur = null;
    if (!L.length && req.partial) req.res({superseded: true});  // stopped before it found anything: not a real result
    else { const r = buildAnalysis(parseFen(req.fen), L, req.term); r.partial = !!req.partial; req.res(r); }
    if (pend) { const n = pend; pend = null; start(n); }
  }
}
chrome.runtime.onMessage.addListener((m, _, res) => {
  if (m.t != 'engine') return;
  init().then(() => {
    const req = {fen: m.fen, ms: m.ms, mpv: m.mpv || 5, sm: m.sm, elo: Number.isFinite(m.elo) ? m.elo : null, res};
    if (cur) { cur.partial = true; if (pend) pend.res({superseded: true}); pend = req; w.postMessage('stop'); }
    else start(req);
  }).catch(() => res({err: 'engine'}));
  return true;
});
