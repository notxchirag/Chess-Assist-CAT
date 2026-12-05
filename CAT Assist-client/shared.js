// Shared chess helpers (no dependencies). Used by content script, background, offscreen engine host and popup.
const CL = {brilliant:'Brilliant', great:'Great', best:'Best', excellent:'Excellent', good:'Good', miss:'Miss', blunder:'Blunder'};
// Chess.com-style move badges: round colored icon with a white glyph
const BGC = {brilliant:'#26c2a3', great:'#749bbf', best:'#81b64c', excellent:'#81b64c', good:'#95b776', miss:'#f7c631', blunder:'#fa412d'};
const BGG = {
  brilliant: '<text x="10" y="14.2" text-anchor="middle" font-size="11.5" font-weight="800" fill="#fff" font-family="Arial,sans-serif">!!</text>',
  great: '<text x="10" y="14.6" text-anchor="middle" font-size="13" font-weight="800" fill="#fff" font-family="Arial,sans-serif">!</text>',
  best: '<polygon points="10,3.6 12.1,7.9 16.8,8.5 13.4,11.8 14.2,16.4 10,14.2 5.8,16.4 6.6,11.8 3.2,8.5 7.9,7.9" fill="#fff"/>',
  excellent: '<path transform="translate(3.6 3.4) scale(.56)" d="M1 21h4V9H1v12zm22-11c0-1.1-.9-2-2-2h-6.31l.95-4.57.03-.32c0-.41-.17-.79-.44-1.06L14.17 1 7.59 7.59C7.22 7.95 7 8.45 7 9v10c0 1.1.9 2 2 2h9c.83 0 1.54-.5 1.84-1.22l3.02-7.05c.09-.23.14-.47.14-.73v-2z" fill="#fff"/>',
  good: '<polyline points="5.2,10.4 8.6,13.8 14.8,6.8" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  miss: '<text x="10" y="14.6" text-anchor="middle" font-size="13" font-weight="800" fill="#fff" font-family="Arial,sans-serif">?</text>',
  blunder: '<text x="10" y="14.2" text-anchor="middle" font-size="11.5" font-weight="800" fill="#fff" font-family="Arial,sans-serif">??</text>'
};
const badge = (n, px = 16) => `<svg class="bd" width="${px}" height="${px}" viewBox="0 0 20 20" aria-label="${CL[n]}"><title>${CL[n]}</title><circle cx="10" cy="10" r="10" fill="${BGC[n]}"/>${BGG[n]}</svg>`;
const FILES = 'abcdefgh', VAL = {p:1,n:3,b:3,r:5,q:9,k:0};
const wpc = cp => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1000, Math.min(1000, cp)))) - 1);
const fmt = cp => Math.abs(cp) >= 9000 ? (cp > 0 ? '+' : '-') + 'M' + (10000 - Math.abs(cp)) : (cp > 0 ? '+' : '') + (cp / 100).toFixed(2);
const sqi = s => (8 - +s[1]) * 8 + FILES.indexOf(s[0]), sqn = i => FILES[i % 8] + (8 - (i >> 3)), isW = c => c === c.toUpperCase();
function expand(pl) { const b = []; for (const ch of pl) if (ch != '/') { if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) b.push(''); else b.push(ch); } return b; }
function placement(b) { let o = ''; for (let r = 0; r < 8; r++) { let e = 0; for (let f = 0; f < 8; f++) { const c = b[r * 8 + f]; if (!c) e++; else { if (e) o += e; e = 0; o += c; } } if (e) o += e; if (r < 7) o += '/'; } return o; }
function parseFen(f) { const [p, t, c, e, h, n] = f.split(' '); return {b: expand(p), t, c: c || '-', e: e || '-', h: +h || 0, n: +n || 1}; }
const toFen = s => `${placement(s.b)} ${s.t} ${s.c || '-'} ${s.e} ${s.h} ${s.n}`;
const material = b => b.reduce((a, c) => a + (c ? (isW(c) ? 1 : -1) * VAL[c.toLowerCase()] : 0), 0);
function guessCastling(b) {
  return (b[60] == 'K' && b[63] == 'R' ? 'K' : '') + (b[60] == 'K' && b[56] == 'R' ? 'Q' : '') + (b[4] == 'k' && b[7] == 'r' ? 'k' : '') + (b[4] == 'k' && b[0] == 'r' ? 'q' : '') || '-';
}
function applyUci(s, u) {
  const b = s.b.slice(), f = sqi(u.slice(0, 2)), t = sqi(u.slice(2, 4)), p = b[f], pl = p.toLowerCase(), w = isW(p);
  let cap = !!b[t], c = s.c, e = '-';
  if (pl == 'p' && u.slice(2, 4) == s.e && !b[t]) { b[w ? t + 8 : t - 8] = ''; cap = true; }
  if (pl == 'k' && Math.abs(t % 8 - f % 8) == 2) { if (t > f) { b[f + 1] = b[f + 3]; b[f + 3] = ''; } else { b[f - 1] = b[f - 4]; b[f - 4] = ''; } }
  b[t] = u[4] ? (w ? u[4].toUpperCase() : u[4]) : p; b[f] = '';
  if (pl == 'k') c = c.replace(w ? /[KQ]/g : /[kq]/g, '');
  for (const [i, r] of [[56, 'Q'], [63, 'K'], [0, 'q'], [7, 'k']]) if (f == i || t == i) c = c.replace(r, '');
  if (pl == 'p' && Math.abs(t - f) == 16) e = sqn((f + t) / 2);
  return {b, t: s.t == 'w' ? 'b' : 'w', c: c || '-', e, h: pl == 'p' || cap ? 0 : s.h + 1, n: s.n + (s.t == 'b' ? 1 : 0)};
}
function lan(s, u) {  // long algebraic, e.g. Ng1-f3, e4xd5, O-O
  const f = sqi(u.slice(0, 2)), t = sqi(u.slice(2, 4)), p = s.b[f]; if (!p) return u;
  const pl = p.toLowerCase(); if (pl == 'k' && Math.abs(t % 8 - f % 8) == 2) return t > f ? 'O-O' : 'O-O-O';
  const cap = s.b[t] || (pl == 'p' && u.slice(2, 4) == s.e);
  return (pl == 'p' ? '' : p.toUpperCase()) + u.slice(0, 2) + (cap ? 'x' : '-') + u.slice(2, 4) + (u[4] ? '=' + u[4].toUpperCase() : '');
}

// ---------- legal move generation (used to follow the game robustly and to find sacrifice candidates) ----------
const KN = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]], KG = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
const DG = [[-1,-1],[-1,1],[1,-1],[1,1]], ST = [[-1,0],[1,0],[0,-1],[0,1]];
function attacked(b, sq, byW) {  // is square sq attacked by the side byW?
  const r = sq >> 3, f = sq & 7, ok = (rr, ff) => rr >= 0 && rr < 8 && ff >= 0 && ff < 8, mine = c => c && isW(c) === byW;
  const pr = byW ? r + 1 : r - 1, pc = byW ? 'P' : 'p';
  for (const df of [-1, 1]) if (ok(pr, f + df) && b[pr * 8 + f + df] === pc) return true;
  for (const [dr, df] of KN) if (ok(r + dr, f + df) && b[(r + dr) * 8 + f + df] === (byW ? 'N' : 'n')) return true;
  for (const [dr, df] of KG) if (ok(r + dr, f + df) && b[(r + dr) * 8 + f + df] === (byW ? 'K' : 'k')) return true;
  for (const [dirs, set] of [[DG, 'bq'], [ST, 'rq']]) for (const [dr, df] of dirs) {
    let rr = r + dr, ff = f + df;
    while (ok(rr, ff)) { const c = b[rr * 8 + ff]; if (c) { if (mine(c) && set.includes(c.toLowerCase())) return true; break; } rr += dr; ff += df; }
  }
  return false;
}
function legalMoves(s) {
  const b = s.b, w = s.t == 'w', out = [], ok = (rr, ff) => rr >= 0 && rr < 8 && ff >= 0 && ff < 8;
  const add = (f, t, q) => {
    const u = sqn(f) + sqn(t) + (q || ''), x = applyUci(s, u), k = x.b.indexOf(w ? 'K' : 'k');
    if (k >= 0 && !attacked(x.b, k, !w)) out.push(u);
  };
  for (let i = 0; i < 64; i++) {
    const p = b[i]; if (!p || isW(p) !== w) continue;
    const pl = p.toLowerCase(), r = i >> 3, f = i & 7;
    if (pl == 'p') {
      const dr = w ? -1 : 1, r1 = r + dr; if (r1 < 0 || r1 > 7) continue;
      const push = t => { if (r1 == (w ? 0 : 7)) for (const q of 'qrbn') add(i, t, q); else add(i, t); };
      if (!b[r1 * 8 + f]) { push(r1 * 8 + f); if (r == (w ? 6 : 1) && !b[(r + 2 * dr) * 8 + f]) add(i, (r + 2 * dr) * 8 + f); }
      for (const df of [-1, 1]) { if (f + df < 0 || f + df > 7) continue; const t = r1 * 8 + f + df; if ((b[t] && isW(b[t]) !== w) || (!b[t] && sqn(t) == s.e)) push(t); }
    } else if (pl == 'n' || pl == 'k') {
      for (const [dr, df] of pl == 'n' ? KN : KG) { if (!ok(r + dr, f + df)) continue; const t = (r + dr) * 8 + f + df; if (!b[t] || isW(b[t]) !== w) add(i, t); }
      if (pl == 'k') {
        const hom = w ? 60 : 4, rk = w ? 'R' : 'r', ks = w ? 'K' : 'k', qs = w ? 'Q' : 'q', safe = (...q) => q.every(x => !attacked(b, x, !w));
        if (i == hom) {
          if (s.c.includes(ks) && !b[hom + 1] && !b[hom + 2] && b[hom + 3] === rk && safe(hom, hom + 1, hom + 2)) add(i, hom + 2);
          if (s.c.includes(qs) && !b[hom - 1] && !b[hom - 2] && !b[hom - 3] && b[hom - 4] === rk && safe(hom, hom - 1, hom - 2)) add(i, hom - 2);
        }
      }
    } else {
      for (const d of pl == 'b' ? DG : pl == 'r' ? ST : DG.concat(ST)) {
        let rr = r + d[0], ff = f + d[1];
        while (ok(rr, ff)) { const t = rr * 8 + ff; if (!b[t]) add(i, t); else { if (isW(b[t]) !== w) add(i, t); break; } rr += d[0]; ff += d[1]; }
      }
    }
  }
  return out;
}
function dfs(s, pl, d) {
  for (const u of legalMoves(s)) { const x = applyUci(s, u); if (d == 1) { if (placement(x.b) === pl) return [u]; } else { const r = dfs(x, pl, d - 1); if (r) return [u].concat(r); } }
  return null;
}
// Which 1..maxPly legal moves turn state s into board placement pl? With allowSwap, also tries the other side to move
// (needed for puzzles, where the opponent plays the first move after the board loads). Returns {path, st} or null.
function inferPath(s, pl, maxPly = 3, allowSwap = false) {
  for (let d = 1; d <= maxPly; d++) for (const st of allowSwap ? [s, {...s, t: s.t == 'w' ? 'b' : 'w', e: '-'}] : [s]) { const p = dfs(st, pl, d); if (p) return {path: p, st}; }
  return null;
}

// ---------- sacrifices ----------
// Moves that put a piece where the opponent can take it, for less than it is worth. Candidates only: the engine decides if they work.
function sacCandidates(s) {
  const w = s.t == 'w', c = [];
  for (const u of legalMoves(s)) {
    if (u[4]) continue;
    const f = sqi(u.slice(0, 2)), t = sqi(u.slice(2, 4)), pl = s.b[f].toLowerCase(); if (pl == 'k') continue;
    const x = applyUci(s, u); if (!attacked(x.b, t, !w)) continue;
    const got = s.b[t] ? VAL[s.b[t].toLowerCase()] : (pl == 'p' && u.slice(2, 4) == s.e ? 1 : 0), loss = VAL[pl] - got;
    if (loss >= 1) c.push({u, loss});
  }
  return c.sort((a, b) => b.loss - a.loss).slice(0, 10).map(x => x.u);
}
// Net material change for the mover at the end of a line, measured after the opponent's last reply. null if the line is too short.
function netMaterial(s, l) {
  const sg = s.t == 'w' ? 1 : -1, m0 = material(s.b); let x = s, net = null;
  l.ucis.forEach((u, i) => { x = applyUci(x, u); if (i % 2 == 1) net = sg * (material(x.b) - m0); });
  return net;
}
// Where in a line does the mover sacrifice? {at: ply index of the sacrificing move (0 = the move itself, 2/4 = a later move), size, uci}
// A sacrifice = material down 2+ after the opponent's reply AND still down 2+ at the end of the line (so plain trades don't count).
function sacPlan(s, l) {
  if (l.ucis.length < 4 && Math.abs(l.cp) < 9000) return null;  // too short to tell a sacrifice from a pending recapture (mate lines excepted)
  const sg = s.t == 'w' ? 1 : -1, st = [s]; l.ucis.forEach(u => st.push(applyUci(st[st.length - 1], u)));
  const end = netMaterial(s, l); if (end === null || end > -2) return null;
  for (let i = 0; i + 2 < st.length; i += 2) if (sg * (material(st[i + 2].b) - material(st[i].b)) <= -2) return {at: i, size: -end, uci: l.ucis[i]};
  return null;
}
function sacSize(s, l) { const p = sacPlan(s, l); return p && p.at == 0 ? p.size : 0; }  // the move itself is a sacrifice
function picksFor(s, L, S) {
  S = S || []; if (!L.length) return {picks: {}, sacs: {}, leads: {}};
  const sg = s.t == 'w' ? 1 : -1, mp = l => wpc(l.cp * sg), top = L[0], by = new Map();
  for (const l of L.concat(S)) { const o = by.get(l.uci); if (!o || l.depth > o.depth + 4) by.set(l.uci, l); }
  const pool = [...by.values()], sacs = {}, leads = {}, tot = {};
  pool.forEach(l => { const pl = sacPlan(s, l); sacs[l.uci] = pl && pl.at == 0 ? pl.size : 0; if (pl && pl.at >= 2) leads[l.uci] = pl; tot[l.uci] = pl ? pl.size : 0; });
  const best = Math.max(...pool.map(mp)), mat = material(s.b);
  const capt = l => !!s.b[sqi(l.uci.slice(2, 4))] || (s.b[sqi(l.uci.slice(0, 2))].toLowerCase() == 'p' && l.uci.slice(2, 4) == s.e);
  const choose = (c, f) => c.reduce((a, l) => { const v = f(l); return v > a.v ? {v, u: l.uci} : a; }, {v: -1e9, u: top.uci}).u;
  const picks = {magnus: top.uci};
  // Tal: among sound-ish moves, strongly prefer real sacrifices, searched for on purpose (see sacCandidates)
  picks.tal = choose(pool.filter(l => best - mp(l) <= 12 && (mp(l) >= 40 || best - mp(l) <= 3)), l => mp(l) + (sacs[l.uci] >= 2 ? 8 * Math.min(sacs[l.uci], 6) : leads[l.uci] ? 4 * Math.min(leads[l.uci].size, 6) : 0) + (capt(l) ? 1.5 : 0));
  // Fischer: clean, principled; exact in endgames or when worse
  picks.fischer = s.b.filter(Boolean).length <= 12 || sg * top.cp <= -150 ? top.uci
    : choose(L.filter(l => best - mp(l) <= 6), l => mp(l) - 4 * (tot[l.uci] || 0) + (capt(l) && sg * mat > 0 ? 3 : 0));
  return {picks, sacs, leads};
}
function buildAnalysis(s, L, term) {
  const m = material(s.b);
  if (!L.length) return {lines: [], cp: term || 0, mat: m, matAfter: m, picks: {}, sacs: {}, leads: {}, over: true};
  const lines = L.map(l => { let x = s; const pv = []; for (const u of l.pv.slice(0, 6)) { pv.push(lan(x, u)); x = applyUci(x, u); } return {uci: l.pv[0], ucis: l.pv.slice(0, 6), san: pv[0], pv, cp: l.cp, depth: l.depth}; });
  const pk = picksFor(s, lines, []);
  return {lines, cp: lines[0].cp, mat: m, matAfter: material(applyUci(s, lines[0].uci).b), picks: pk.picks, sacs: pk.sacs, leads: pk.leads};
}
const findLine = (a, u) => a && a.lines && a.lines.concat(a.sacLines || []).find(l => l.uci == u);
function cls(A, B, uci, w) {
  if (!A || !B || !A.lines || !A.lines.length) return null;
  const s = w ? 1 : -1, wb = wpc(s * A.cp), wa = wpc(s * B.cp), loss = Math.max(0, wb - wa), best = A.lines[0].uci == uci;
  const sacd = s * (B.matAfter - A.mat) <= -2; let n;
  if (loss <= 2 && sacd && wa >= 40 && wb < 95) n = 'brilliant';
  else if (best && A.lines[1] && wb - wpc(s * A.lines[1].cp) >= 12 && wb < 95) n = 'great';
  else if (best || loss < .4) n = 'best'; else if (loss < 2) n = 'excellent'; else if (loss < 5) n = 'good';
  else if (loss < 20) n = 'miss'; else n = 'blunder';
  return {n, w};
}
function arrow(u, c, w, dash, flip) {
  const xy = s => { const F = FILES.indexOf(s[0]), R = +s[1] - 1; return [(flip ? 7 - F : F) + .5, (flip ? R : 7 - R) + .5]; };
  const [a, b] = xy(u.slice(0, 2)), [x, y] = xy(u.slice(2, 4)), dx = x - a, dy = y - b, l = Math.hypot(dx, dy) || 1, e = .32;
  return `<line x1="${a}" y1="${b}" x2="${x - dx / l * e}" y2="${y - dy / l * e}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" opacity=".85" ${dash ? 'stroke-dasharray=".2 .2"' : ''}/><polygon points="0,-.3 .5,0 0,.3" fill="${c}" opacity=".9" transform="translate(${x - dx / l * e},${y - dy / l * e}) rotate(${Math.atan2(dy, dx) * 180 / Math.PI})"/>`;
}
// Brilliant / sacrifice arrows. All need FXDEFS (a blur filter) inside the same <svg>.
const FXDEFS = '<defs><filter id="fxg" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation=".11"/></filter></defs>', FXC = '#26c2a3';
function geom(u, flip, e) {
  const xy = s => { const F = FILES.indexOf(s[0]), R = +s[1] - 1; return [(flip ? 7 - F : F) + .5, (flip ? R : 7 - R) + .5]; };
  const [a, b] = xy(u.slice(0, 2)), [x, y] = xy(u.slice(2, 4)), dx = x - a, dy = y - b, l = Math.hypot(dx, dy) || 1;
  return {a, b, x, y, ex: x - dx / l * e, ey: y - dy / l * e, ang: Math.atan2(dy, dx) * 180 / Math.PI};
}
const fxLine = (g, w, extra) => `<line x1="${g.a}" y1="${g.b}" x2="${g.ex}" y2="${g.ey}" stroke-width="${w}" stroke-linecap="round" ${extra}`;
const fxHead = (g, k, op) => `<polygon points="0,${-.34 * k} ${.58 * k},0 0,${.34 * k}" fill="${FXC}" opacity="${op}" transform="translate(${g.ex},${g.ey}) rotate(${g.ang})"/>`;
const fxBadge = (g, txt, ghost) => `<g transform="translate(${g.x + .27},${g.y - .27})"><circle r=".21" fill="${ghost ? '#134e45' : FXC}" stroke="#fff" stroke-width=".03"${ghost ? ' stroke-dasharray=".07 .05"' : ''}/><text y=".08" text-anchor="middle" font-size=".25" font-weight="800" fill="#fff" font-family="Arial,sans-serif">${txt}</text></g>`;
// the move itself is a sacrifice: glow, flowing shimmer, "!!"
function brilliantArrow(u, flip) {
  const g = geom(u, flip, .36);
  return `<g>${fxLine(g, .32, `stroke="${FXC}" opacity=".5" filter="url(#fxg)"><animate attributeName="opacity" values=".3;.8;.3" dur="1.6s" repeatCount="indefinite"/></line>`)}`
    + fxLine(g, .17, `stroke="${FXC}" opacity=".95"/>`)
    + fxLine(g, .05, `stroke="#fff" opacity=".9" stroke-dasharray=".12 .22"><animate attributeName="stroke-dashoffset" from="0" to="-.34" dur=".7s" repeatCount="indefinite"/></line>`)
    + fxHead(g, 1, 1) + fxBadge(g, '!!', false) + '</g>';
}
// a quiet move that prepares a sacrifice: solid teal arrow numbered "1"
function setupArrow(u, flip) {
  const g = geom(u, flip, .34);
  return `<g>${fxLine(g, .26, `stroke="${FXC}" opacity=".35" filter="url(#fxg)"/>`)}${fxLine(g, .13, `stroke="${FXC}" opacity=".95"/>`)}${fxHead(g, .9, .95)}${fxBadge(g, '1', false)}</g>`;
}
// preview of the sacrifice that follows (after the opponent replies): dotted teal arrow with a dashed "!!"
function ghostArrow(u, flip) {
  const g = geom(u, flip, .3);
  return `<g>${fxLine(g, .1, `stroke="${FXC}" opacity=".7" stroke-dasharray=".1 .12"/>`)}${fxHead(g, .75, .7)}${fxBadge(g, '!!', true)}</g>`;
}
function arrows(a, mode, flip) {
  if (!a || !a.lines || !a.lines.length) return '';
  const pk = a.picks && a.picks[mode];
  // One clear, ordinary arrow for the selected best move. No sacrifice-hunt, setup, or ghost arrows.
  return arrow(pk || a.lines[0].uci, '#3ddc84', .16, 0, flip);
}

// ---------- evaluation bar + move explainer ----------
const barPct = cp => Math.abs(cp) >= 9000 ? (cp > 0 ? 100 : 0) : Math.max(2, Math.min(98, wpc(cp)));  // white's share of the bar
const PN = {p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'};
function pieceAttacks(b, i) {
  const p = b[i], pl = p.toLowerCase(), r = i >> 3, f = i & 7, w = isW(p), out = [], ok = (rr, ff) => rr >= 0 && rr < 8 && ff >= 0 && ff < 8;
  if (pl == 'p') { for (const df of [-1, 1]) if (ok(r + (w ? -1 : 1), f + df)) out.push((r + (w ? -1 : 1)) * 8 + f + df); }
  else if (pl == 'n' || pl == 'k') { for (const [dr, df] of pl == 'n' ? KN : KG) if (ok(r + dr, f + df)) out.push((r + dr) * 8 + f + df); }
  else for (const d of pl == 'b' ? DG : pl == 'r' ? ST : DG.concat(ST)) {
    let rr = r + d[0], ff = f + d[1];
    while (ok(rr, ff)) { out.push(rr * 8 + ff); if (b[rr * 8 + ff]) break; rr += d[0]; ff += d[1]; }
  }
  return out;
}
const evalWord = v => v >= 300 ? 'completely winning' : v >= 120 ? 'clearly better' : v >= 40 ? 'slightly better' : v > -40 ? 'about equal' : v > -120 ? 'slightly worse' : v > -300 ? 'clearly worse' : 'losing';
// Plain-language reasons for a move, from what the engine found. Returns {facts, tactic, evalText}.
function describeMove(s, line, alt) {
  const u = line.uci, w = s.t == 'w', sg = w ? 1 : -1, f = sqi(u.slice(0, 2)), t = sqi(u.slice(2, 4)), p = s.b[f], pl = p.toLowerCase(), x = applyUci(s, u);
  const side = w ? 'White' : 'Black', mine = sg * line.cp, tac = [], pos = [];
  const cap = s.b[t] ? s.b[t].toLowerCase() : (pl == 'p' && u.slice(2, 4) == s.e ? 'p' : '');
  const kOpp = x.b.indexOf(w ? 'k' : 'K'), check = kOpp >= 0 && attacked(x.b, kOpp, w);
  const mate = Math.abs(line.cp) >= 9000 ? 10000 - Math.abs(line.cp) : 0, net = netMaterial(s, line), plan = sacPlan(s, line), sac = plan && plan.at == 0 ? plan.size : 0;
  const isMate = check && legalMoves(x).length == 0;
  if (isMate) tac.push('Checkmate.');
  else if (mate && mine > 0) tac.push(`Forces checkmate in ${mate}.`);
  else if (mate && mine < 0) tac.push(`Every move loses; the best try still runs into mate in ${mate}.`);
  if (pl == 'k' && Math.abs(t % 8 - f % 8) == 2) pos.push(`Castles ${t > f ? 'kingside' : 'queenside'}, getting the king safe and the rook into play.`);
  if (u[4]) tac.push(`Promotes the pawn to a ${PN[u[4]]}.`);
  if (cap) { const cv = VAL[cap], pv = VAL[pl]; tac.push(cv > pv ? `Captures the ${PN[cap]} with a ${PN[pl]}, winning material.` : cv == pv ? `Trades the ${PN[pl]} for the ${PN[cap]}.` : `Captures the ${PN[cap]}.`); }
  if (sac >= 2) tac.push(`A sacrifice: gives up about ${sac} points of material${mine > -60 ? `, but the engine still rates it ${fmt(line.cp)}` : `, which is risky at ${fmt(line.cp)}`}.`);
  else if (plan && plan.at >= 2) tac.push(`Sets up a sacrifice: after the reply, ${line.pv[plan.at]} gives up about ${plan.size} points of material${mine > -60 ? `, which the engine rates ${fmt(line.cp)}` : ', which is risky'}.`);
  else if (net !== null && net >= 2 && !cap) tac.push(`Wins about ${net} points of material by the end of the line.`);
  if (check && !isMate && !mate) tac.push('Gives check.');
  const tg = pieceAttacks(x.b, t).filter(q => x.b[q] && isW(x.b[q]) !== w && x.b[q].toLowerCase() != 'k' && VAL[x.b[q].toLowerCase()] >= 3 && (VAL[x.b[q].toLowerCase()] > VAL[pl] || !attacked(x.b, q, !w)));
  if (!isMate && tg.length >= 2) tac.push(`Forks the ${tg.slice(0, 3).map(q => PN[x.b[q].toLowerCase()]).join(' and ')}.`);
  else if (!isMate && tg.length == 1 && !cap) tac.push(`Attacks the ${PN[x.b[tg[0]].toLowerCase()]}${attacked(x.b, tg[0], !w) ? '' : ', which is undefended'}.`);
  if (!cap && VAL[pl] >= 3 && attacked(s.b, f, !w) && !attacked(x.b, t, !w)) pos.push(`Moves the ${PN[pl]} out of attack.`);
  if (s.n <= 12 && (pl == 'n' || pl == 'b') && [57, 62, 1, 6, 58, 61, 2, 5].includes(f)) pos.push(`Develops the ${PN[pl]}.`);
  if (s.n <= 10 && pl == 'p' && [27, 28, 35, 36].includes(t)) pos.push('Fights for the center.');
  if (pl == 'k' && Math.abs(t % 8 - f % 8) != 2 && s.b.filter(Boolean).length <= 14) pos.push('Activates the king for the endgame.');
  if (alt && !mate && mine - sg * alt.cp >= 150) pos.push(`The only good move: ${alt.san} would drop to ${fmt(alt.cp)}.`);
  const facts = tac.concat(pos);
  if (!facts.length) facts.push('A quiet move with no immediate tactic; it improves the position step by step.');
  return {facts: facts.slice(0, 3), tactic: tac[0] || '', evalText: mate ? '' : `After it, ${mine > -40 && mine < 40 ? 'the position is about equal' : side + ' is ' + evalWord(mine)} (${fmt(line.cp)}).`};
}
// Explain a move that was actually played, given analysis before (A) and after (B). sPrev = position before the move.
function explainPlayed(A, B, mv, w, c, sPrev, sAfter) {
  if (!A || !B || !c || !A.lines.length) return [];
  const sg = w ? 1 : -1, wb = wpc(sg * A.cp), wa = wpc(sg * B.cp), loss = Math.max(0, wb - wa), best = A.lines[0], out = [];
  const played = findLine(A, mv.uci), alt = A.lines[1];
  switch (c.n) {
    case 'brilliant': {
      const impact = played ? describeMove(sPrev, played, null) : null;
      out.push(`Brilliant: the move gives up material, but the engine's continuation shows that the compensation is real. After the best reply sequence, the position remains ${evalWord(sg * B.cp)} for the mover (${fmt(B.cp)}).`);
      if (impact && impact.facts.length) out.push(`Game impact: ${impact.facts.join(' ')}`);
      if (alt) {
        const gap = Math.max(0, wpc(sg * A.cp) - wpc(sg * alt.cp));
        if (gap > 1) out.push(`The practical difference: the best alternative (${alt.san}) gives the opponent a better result, while this sacrifice preserves the advantage or equality.`);
      }
      break;
    }
    case 'great': out.push(`A great find${alt ? `: the next best move, ${alt.san}, would have been ${fmt(alt.cp)}` : ''}.`); break;
    case 'best': out.push('The engine\'s top choice.'); break;
    case 'excellent': out.push(`Almost as good as the best move${best.uci != mv.uci ? ` (${best.san}, ${fmt(best.cp)})` : ''}.`); break;
    case 'good': out.push(`A reasonable move, though ${best.san} (${fmt(best.cp)}) was a little better.`); break;
    default: {
      out.push(`${CL[c.n]}: win chance drops from ${wb.toFixed(0)}% to ${wa.toFixed(0)}%.`);
      out.push(`Better was ${best.san} (${fmt(best.cp)}).`);
      if (B.lines && B.lines[0] && sAfter) { const d = describeMove(sAfter, B.lines[0], null); if (d.tactic) out.push(d.tactic == 'Checkmate.' ? `It allows checkmate with ${B.lines[0].san}.` : `It allows ${B.lines[0].san}, which ${d.tactic[0].toLowerCase() + d.tactic.slice(1)}`); }
    }
  }
  if (played && ['brilliant', 'great', 'best'].includes(c.n)) { const d = describeMove(sPrev, played, c.n == 'great' ? null : null); out.push(...d.facts.slice(0, 2)); }
  return out;
}
