/* Lab 1: 2D vector playground. Real cosine, dot product and Euclidean distance over invented 2D vectors. */
Course.lab('embeddings-playground', (root, ui) => {
  const { h } = ui;
  const NS = 'http://www.w3.org/2000/svg';
  const S = (tag, attrs = {}, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; };
  // Invented vectors: [letter, title, angle in degrees, length]
  const DOCS = [
    ['A', 'Blocking morning light', 22, 1],
    ['B', 'Choosing bedroom curtains', 52, 1],
    ['C', 'Complete bedroom guide', 36, 2.1],
    ['D', 'Keeping a cold room warm', 84, 1],
    ['E', 'Dealing with damp walls', 150, 1],
    ['F', 'Cleaning mould off tiles', 174, 1.25],
    ['G', 'Refund policy', 262, 1],
  ];
  const rad = d => d * Math.PI / 180, vec = (a, l) => [l * Math.cos(rad(a)), l * Math.sin(rad(a))];
  const len = v => Math.hypot(v[0], v[1]), dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  const cos = (a, b) => dot(a, b) / (len(a) * len(b));
  const unit = v => { const l = len(v); return [v[0] / l, v[1] / l]; };
  const W = 380, C = W / 2, K = 78; // pixels per unit
  const px = v => [C + v[0] * K, C - v[1] * K];

  let metric = 'cosine';
  const angle = ui.slider({ label: 'Query direction', min: 0, max: 359, step: 1, value: 8, format: v => v + '°', onInput: draw });
  const length = ui.slider({ label: 'Query length', min: 0.3, max: 2.2, step: 0.1, value: 1.5, format: v => v.toFixed(1), onInput: draw });
  const floor = ui.slider({ label: 'Threshold: lowest cosine that counts as a match', min: 0, max: 1, step: 0.01, value: 0.8, format: v => v.toFixed(2), onInput: draw });
  const pick = ui.choice('Score used for ranking', [['cosine', 'Cosine'], ['dot', 'Dot product'], ['euclid', 'Euclidean distance']], 'cosine', v => { metric = v; draw(); });
  const norm = ui.toggle('Scale every vector to length 1 first', false, draw);
  const svg = S('svg', { viewBox: `0 0 ${W} ${W}`, role: 'img', style: 'display:block;width:100%;max-width:26rem;height:auto;margin:0 auto' });
  // the knob stays in the page while the rest is redrawn, so a touch drag is not cut off
  const pic = S('g'), knob = S('rect', { width: 22, height: 22, style: 'fill:var(--msg);stroke:var(--ink);stroke-width:2;cursor:grab;touch-action:none' });
  svg.append(pic, knob);
  const list = h('div'), end = h('div'), info = h('p', { style: { margin: '1rem 0 .6rem' } });

  function setFromPoint(ev) {
    const r = svg.getBoundingClientRect(), k = W / r.width;
    const x = ((ev.clientX - r.left) * k - C) / K, y = (C - (ev.clientY - r.top) * k) / K;
    const l = Math.hypot(x, y); if (l < 0.05) return;
    angle.set(Math.round((Math.atan2(y, x) * 180 / Math.PI + 360) % 360)); length.set(Math.max(0.3, Math.min(2.2, Math.round(l * 10) / 10))); draw();
  }
  let dragging = false;
  knob.addEventListener('touchstart', e => e.preventDefault(), { passive: false }); // stop the page scrolling instead of dragging
  knob.addEventListener('pointerdown', e => { dragging = true; svg.setPointerCapture(e.pointerId); e.preventDefault(); });
  svg.addEventListener('click', setFromPoint);
  svg.addEventListener('pointermove', e => { if (dragging) setFromPoint(e); });
  const stop = () => { dragging = false; };
  svg.addEventListener('pointerup', stop); svg.addEventListener('pointercancel', stop);

  function rank(q, docs, m) {
    const sc = docs.map(d => m === 'cosine' ? cos(q, d) : m === 'dot' ? dot(q, d) : -Math.hypot(q[0] - d[0], q[1] - d[1]));
    // scores closer than rounding error are ties, so equal angles rank the same under every score
    return sc.map((s, i) => [i, s]).sort((a, b) => Math.abs(b[1] - a[1]) > 1e-9 ? b[1] - a[1] : a[0] - b[0]);
  }

  function draw() {
    const n = norm.checked;
    let q = vec(angle.value, length.value), docs = DOCS.map(d => vec(d[2], d[3]));
    if (n) { q = unit(q); docs = docs.map(unit); }
    const cosines = docs.map(d => cos(q, d));
    const order = rank(q, docs, metric), cosOrder = rank(q, docs, 'cosine');
    const same = order.every((o, i) => o[0] === cosOrder[i][0]);
    const pass = cosines.filter(c => c >= floor.value).length;
    const best = order[0][0];

    /* drawing */
    pic.replaceChildren();
    svg.setAttribute('aria-label', `Seven document arrows and one query arrow from a shared origin. The query points at ${angle.value} degrees with length ${q && len(q).toFixed(1)}. Top result: ${DOCS[best][1]}.`);
    pic.append(S('circle', { cx: C, cy: C, r: K, class: 'd-line d-dash', style: 'stroke:var(--rule);stroke-width:1.5' }),
      S('line', { x1: 8, y1: C, x2: W - 8, y2: C, style: 'stroke:var(--rule);stroke-width:1' }), S('line', { x1: C, y1: 8, x2: C, y2: W - 8, style: 'stroke:var(--rule);stroke-width:1' }),
      S('text', { x: C + K + 4, y: C + 16, class: 'd-small' }, 'length 1'));
    docs.forEach((d, i) => {
      const [x, y] = px(d), ok = cosines[i] >= floor.value, u = unit(d);
      pic.append(S('line', { x1: C, y1: C, x2: x, y2: y, style: `stroke:var(${ok ? '--ok' : '--soft'});stroke-width:${i === best ? 4 : 2}${ok ? '' : ';stroke-dasharray:5 4'}` }),
        S('circle', { cx: x, cy: y, r: i === best ? 7 : 4.5, style: `fill:var(${ok ? '--ok' : '--soft'})` }),
        S('text', { x: x + u[0] * 15, y: y - u[1] * 15 + 5, class: 'd-title d-mid' }, DOCS[i][0]));
    });
    const [qx, qy] = px(q), qu = unit(q);
    pic.append(S('line', { x1: C, y1: C, x2: qx, y2: qy, style: 'stroke:var(--msg);stroke-width:5' }), S('line', { x1: C, y1: C, x2: qx, y2: qy, style: 'stroke:var(--ink);stroke-width:1.5' }));
    knob.setAttribute('x', qx - 11); knob.setAttribute('y', qy - 11); knob.setAttribute('transform', `rotate(45 ${qx} ${qy})`);
    pic.append(S('text', { x: qx + qu[0] * 26, y: qy - qu[1] * 26 + 5, class: 'd-title d-mid' }, 'Q'));

    /* ranking */
    const vals = order.map(o => o[1]), hi = Math.max(...vals), lo = Math.min(...vals);
    list.replaceChildren(...order.map(([i, s], r) => {
      const ok = cosines[i] >= floor.value;
      const frac = metric === 'cosine' ? Math.max(0, s) : metric === 'dot' ? Math.max(0, s) / Math.max(hi, 0.001) : 1 - (-s) / Math.max(-lo, 0.001) * 0.95;
      const b = ui.bar('', frac, (metric === 'euclid' ? -s : s).toFixed(2), ok ? '' : 'mute');
      b.firstChild.replaceChildren(h('b', {}, `${r + 1}. ${DOCS[i][0]} `), h('small', {}, DOCS[i][1] + (ok ? ' (match)' : ' (below)')));
      b.style.gridTemplateColumns = 'minmax(0,13rem) minmax(3.5rem,1fr) 3.2rem';
      return b;
    }));
    const deg = Math.round(Math.acos(Math.max(-1, Math.min(1, cosines[best]))) * 180 / Math.PI);
    info.replaceChildren(h('b', {}, metric === 'cosine' ? 'Cosine' : metric === 'dot' ? 'Dot product' : 'Euclidean distance (smaller is closer)'), `. Top result ${DOCS[best][0]} sits ${deg}° from the query, so its cosine is ${cosines[best].toFixed(2)}. ${pass} of 7 reach the threshold.`);

    let tone, text;
    if (metric !== 'cosine' && !same) {
      const c1 = cosOrder[0][0];
      tone = 'msg';
      text = metric === 'dot'
        ? `Dot product puts ${DOCS[best][0]} first, cosine puts ${DOCS[c1][0]} first. Dot product multiplies in the length, so a long vector wins even when a shorter one points closer to the query. Tick "Scale every vector to length 1" and the two orders become the same.`
        : `Euclidean distance orders the documents differently from cosine here, because it measures the gap between arrow tips and so cares about length. Change the query length and watch the order move. Scale everything to length 1 and it agrees with cosine.`;
      if (best === c1) text = `The top result is the same as with cosine, but the order below it differs, because this score also reacts to vector length. Scale everything to length 1 and the orders match.`;
    } else if (metric !== 'cosine') {
      tone = 'ok'; text = n ? 'With every vector at length 1, cosine, dot product and Euclidean distance give the same order. This is why most systems store unit vectors and then use the cheapest score, the dot product.' : metric === 'dot' ? 'Same order as cosine at this position. Turn the query to another direction, such as 10°, to find a place where they disagree.' : 'Same order as cosine at this position. Change the direction or the length of the query to find a place where they disagree.';
    } else if (pass === 0) {
      tone = 'bad'; text = `Nothing reaches ${floor.value.toFixed(2)}, yet ${DOCS[best][0]} is still "the top result" with a cosine of ${cosines[best].toFixed(2)}. A ranking always has a first place. Only a threshold lets the system say "I found nothing good".`;
    } else {
      tone = 'ok'; text = `${pass} of 7 documents match. Now change only the query length: every cosine stays the same, because cosine looks at direction and ignores length. Then point the query at 320° and see what "top result" means when nothing is close.`;
    }
    end.replaceChildren(ui.verdict(tone, text));
  }

  root.append(
    h('p', {}, 'Each arrow is an invented 2D embedding. Drag the yellow diamond, click the picture, or use the sliders to move the query Q. Solid arrows reach the threshold; dashed arrows do not.'),
    h('div', { class: 'cols' }, h('div', {}, svg), h('div', {}, angle.el, length.el, floor.el, h('p', { style: { margin: '0 0 .3rem' } }, h('b', {}, 'Score used for ranking')), pick.el, norm.el)),
    info, list, end,
    h('p', {}, h('small', {}, 'Simplified: real embeddings have hundreds of numbers and their directions have no names. The arithmetic is the same.')));
  draw();
});

/* Lab 2: a real small HNSW index built in the browser. Recall and work are measured, not modelled. */
Course.lab('embeddings-hnsw', (root, ui) => {
  const { h } = ui;
  const NS = 'http://www.w3.org/2000/svg';
  const S = (tag, attrs = {}, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; };
  const K = 10, NQ = 60, EFC = 40, SWEEP = [10, 14, 20, 30, 45, 70, 110, 200];
  const dataCache = {}, indexCache = {};

  /* clustered data: 14 centres plus noise, D numbers per point, flat Float32Array */
  function makeData(n, D) {
    const key = n + ':' + D; if (dataCache[key]) return dataCache[key];
    const r = ui.rng(11 + n + D * 1000), g = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
    const nc = 14, cen = new Float32Array(nc * D); for (let i = 0; i < cen.length; i++) cen[i] = g();
    const spread = D === 2 ? 0.28 : 0.55;
    const gen = m => { const a = new Float32Array(m * D); for (let i = 0; i < m; i++) { const c = Math.floor(r() * nc); for (let d = 0; d < D; d++) a[i * D + d] = cen[c * D + d] + spread * g(); } return a; };
    const X = gen(n), Q = gen(NQ), truth = [];
    for (let q = 0; q < NQ; q++) { // exact answer: check every point
      const ds = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let d = 0; d < D; d++) { const t = X[i * D + d] - Q[q * D + d]; s += t * t; } ds[i] = s; }
      truth.push(Array.from(ds.keys()).sort((a, b) => ds[a] - ds[b]).slice(0, K));
    }
    return dataCache[key] = { n, D, X, Q, truth };
  }

  /* HNSW (Malkov and Yashunin 2016), with the simple "keep the closest" neighbour rule */
  function build(data, M, layered) {
    const key = [data.n, data.D, M, layered].join(':'); if (indexCache[key]) return indexCache[key];
    const { n, D, X } = data, r = ui.rng(5 + M), mL = 1 / Math.log(Math.max(M, 2));
    const links = [], level = new Int32Array(n), mark = new Uint32Array(n); let stamp = 0, entry = -1, top = -1, count = 0;
    const dist = (v, off, i) => { count++; let s = 0; for (let d = 0, b = i * D; d < D; d++) { const t = X[b + d] - v[off + d]; s += t * t; } return s; };
    // best-first search on one layer; returns up to ef [dist, id] pairs, nearest first
    function searchLayer(v, off, eps, ef, l, seen) {
      stamp++; const cand = [], res = [];
      for (const e of eps) { mark[e[1]] = stamp; cand.push(e); res.push(e); seen && seen.push(e[1]); }
      cand.sort((a, b) => a[0] - b[0]); res.sort((a, b) => a[0] - b[0]);
      while (cand.length) {
        const c = cand.shift(); if (res.length >= ef && c[0] > res[res.length - 1][0]) break;
        for (const nb of links[c[1]][l]) {
          if (mark[nb] === stamp) continue; mark[nb] = stamp;
          const d = dist(v, off, nb); seen && seen.push(nb);
          if (res.length < ef || d < res[res.length - 1][0]) {
            const e = [d, nb]; let i = cand.length; while (i > 0 && cand[i - 1][0] > d) i--; cand.splice(i, 0, e);
            i = res.length; while (i > 0 && res[i - 1][0] > d) i--; res.splice(i, 0, e); if (res.length > ef) res.pop();
          }
        }
      }
      return res;
    }
    for (let i = 0; i < n; i++) {
      const lv = layered ? Math.floor(-Math.log(1 - r()) * mL) : 0; level[i] = lv;
      links.push(Array.from({ length: lv + 1 }, () => []));
      if (entry < 0) { entry = i; top = lv; continue; }
      let eps = [[dist(X, i * D, entry), entry]];
      for (let l = top; l > lv; l--) eps = searchLayer(X, i * D, eps, 1, l);
      for (let l = Math.min(lv, top); l >= 0; l--) {
        const found = searchLayer(X, i * D, eps, EFC, l), cap = l === 0 ? 2 * M : M;
        for (const [, nb] of found.slice(0, M)) {
          links[i][l].push(nb); const back = links[nb][l]; back.push(i);
          if (back.length > cap) { // prune: keep the closest
            const ds = back.map(x => [dist(X, nb * D, x), x]).sort((a, b) => a[0] - b[0]).slice(0, cap); back.length = 0; ds.forEach(e => back.push(e[1]));
          }
        }
        eps = found;
      }
      if (lv > top) { top = lv; entry = i; }
    }
    let nLinks = 0; for (const ls of links) for (const l of ls) nLinks += l.length;
    function search(Qa, qi, ef, seen) {
      count = 0; let eps = [[dist(Qa, qi * D, entry), entry]]; seen && seen.push(entry);
      for (let l = top; l > 0; l--) eps = searchLayer(Qa, qi * D, eps, 1, l, seen);
      const res = searchLayer(Qa, qi * D, eps, Math.max(ef, K), 0, seen).slice(0, K).map(e => e[1]);
      return { ids: res, work: count };
    }
    return indexCache[key] = { search, nLinks, layers: top + 1, sweep: null };
  }
  function measure(data, idx, ef) {
    let hit = 0, work = 0;
    for (let q = 0; q < NQ; q++) { const r = idx.search(data.Q, q, ef), t = new Set(data.truth[q]); hit += r.ids.filter(i => t.has(i)).length; work += r.work; }
    return { ef, recall: hit / (NQ * K), work: work / NQ };
  }

  let n = 2000, D = 16, qi = null; // null: start on the query the search does worst on
  const mS = ui.slider({ label: 'M: links kept per point (set when the index is built)', min: 2, max: 24, step: 1, value: 6, onInput: draw });
  const efS = ui.slider({ label: 'ef: candidates kept during a search (set per query)', min: 10, max: 200, step: 2, value: 14, onInput: draw });
  const nC = ui.choice('Points', [[500, '500 points'], [2000, '2,000 points'], [4000, '4,000 points']], 2000, v => { n = v; draw(); });
  const dC = ui.choice('Numbers per vector', [[2, '2 numbers'], [16, '16 numbers'], [32, '32 numbers']], 16, v => { D = v; draw(); });
  const lay = ui.toggle('Use upper layers (the H in HNSW)', true, draw);
  const stats = h('div', { class: 'cols', style: { marginTop: '1rem' } }), end = h('div');
  const CW = 420, CH = 260, MW = 380;
  const curve = S('svg', { viewBox: `0 0 ${CW} ${CH}`, role: 'img', style: 'display:block;width:100%;height:auto' });
  const map = S('svg', { viewBox: `0 0 ${MW} ${MW}`, role: 'img', style: 'display:block;width:100%;max-width:26rem;height:auto;margin:0 auto' });
  const mapNote = h('p', { style: { margin: '.4rem 0 0' } });

  function draw() {
    const data = makeData(n, D), idx = build(data, mS.value, lay.checked);
    if (!idx.sweep) idx.sweep = SWEEP.map(ef => measure(data, idx, ef));
    const cur = measure(data, idx, efS.value), share = cur.work / n;
    stats.replaceChildren(
      ui.stat('recall@10: share of the true 10 nearest that were found', (cur.recall * 100).toFixed(1) + '%'),
      ui.stat(`distances computed per query (exact search needs ${n.toLocaleString('en')})`, Math.round(cur.work).toLocaleString('en')),
      ui.stat(`links stored, in ${idx.layers} layer${idx.layers > 1 ? 's' : ''} (extra memory)`, idx.nLinks.toLocaleString('en')));

    /* recall against work, measured for 8 values of ef */
    const L = 52, R = CW - 22, T = 14, B = CH - 44, lx = p => L + (Math.log10(Math.max(0.5, Math.min(100, p))) - Math.log10(0.5)) / (2 - Math.log10(0.5)) * (R - L);
    const lowest = Math.min(cur.recall, ...idx.sweep.map(s => s.recall)), y0 = Math.max(0, Math.floor(lowest * 10 - 0.5) / 10), ly = v => B - (v - y0) / (1 - y0) * (B - T);
    curve.replaceChildren();
    curve.setAttribute('aria-label', `Recall against share of points examined. At ef ${efS.value}: recall ${(cur.recall * 100).toFixed(0)} percent while examining ${(share * 100).toFixed(1)} percent of the points.`);
    for (const p of [1, 3, 10, 30, 100]) curve.append(S('line', { x1: lx(p), y1: T, x2: lx(p), y2: B, style: 'stroke:var(--rule);stroke-width:1' }), S('text', { x: lx(p), y: B + 17, class: 'd-small d-mid' }, p + '%'));
    for (let v = y0; v <= 1.0001; v += (1 - y0) / 4) curve.append(S('line', { x1: L, y1: ly(v), x2: R, y2: ly(v), style: 'stroke:var(--rule);stroke-width:1' }), S('text', { x: L - 6, y: ly(v) + 4, class: 'd-small', 'text-anchor': 'end' }, (+(v * 100).toFixed(1)) + '%'));
    curve.append(S('text', { x: (L + R) / 2, y: CH - 6, class: 'd-small d-mid' }, 'share of all points examined per query (log scale)'),
      S('text', { x: 12, y: (T + B) / 2, class: 'd-small d-mid', transform: `rotate(-90 12 ${(T + B) / 2})` }, 'recall@10'),
      S('path', { d: idx.sweep.map((s, i) => (i ? 'L' : 'M') + lx(s.work / n * 100).toFixed(1) + ' ' + ly(s.recall).toFixed(1)).join(' '), class: 'd-line', style: 'stroke:var(--info)' }));
    idx.sweep.forEach(s => curve.append(S('circle', { cx: lx(s.work / n * 100), cy: ly(s.recall), r: 3.5, style: 'fill:var(--info)' })));
    curve.append(S('rect', { x: lx(100) - 6, y: ly(1) - 6, width: 12, height: 12, style: 'fill:var(--ok);stroke:var(--ink);stroke-width:1.5' }), S('text', { x: lx(100) - 12, y: ly(1) + 18, class: 'd-small', 'text-anchor': 'end' }, 'exact scan'));
    const cx = lx(share * 100), cy = ly(cur.recall);
    curve.append(S('rect', { x: cx - 8, y: cy - 8, width: 16, height: 16, transform: `rotate(45 ${cx} ${cy})`, style: 'fill:var(--msg);stroke:var(--ink);stroke-width:2' }),
      S('text', { x: Math.min(cx + 14, R - 60), y: Math.min(cy + 22, B - 6), class: 'd-title' }, 'ef ' + efS.value));

    /* map of one query */
    if (qi === null) { let worst = K + 1; for (let i = 0; i < NQ; i++) { const t = new Set(data.truth[i]), hits = idx.search(data.Q, i, efS.value).ids.filter(x => t.has(x)).length; if (hits < worst) { worst = hits; qi = i; } } }
    const seen = [], q = qi % NQ, res = idx.search(data.Q, q, efS.value, seen), truth = data.truth[q], got = new Set(res.ids);
    let x0 = 1e9, x1 = -1e9, yA = 1e9, yB = -1e9; for (let i = 0; i < n; i++) { const x = data.X[i * D], y = data.X[i * D + 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); yA = Math.min(yA, y); yB = Math.max(yB, y); }
    const sx = x => 10 + (x - x0) / (x1 - x0) * (MW - 20), sy = y => MW - 10 - (y - yA) / (yB - yA) * (MW - 20), P = i => [sx(data.X[i * D]), sy(data.X[i * D + 1])];
    const dots = ids => ids.map(i => { const [x, y] = P(i); return `M${x.toFixed(1)} ${y.toFixed(1)}h0`; }).join('');
    const missed = truth.filter(i => !got.has(i)), found = truth.filter(i => got.has(i));
    map.replaceChildren();
    map.setAttribute('aria-label', `Map of ${n} points. For this query the search computed ${seen.length} distances and found ${found.length} of the 10 true nearest points.`);
    map.append(S('path', { d: dots(Array.from({ length: n }, (_, i) => i)), style: 'stroke:var(--rule);stroke-width:3;stroke-linecap:round;fill:none' }),
      S('path', { d: dots(seen), style: 'stroke:var(--info);stroke-width:4.5;stroke-linecap:round;fill:none' }));
    found.forEach(i => { const [x, y] = P(i); map.append(S('circle', { cx: x, cy: y, r: 6, style: 'fill:none;stroke:var(--ok);stroke-width:2.5' })); });
    missed.forEach(i => { const [x, y] = P(i); map.append(S('path', { d: `M${x - 6} ${y - 6}L${x + 6} ${y + 6}M${x - 6} ${y + 6}L${x + 6} ${y - 6}`, style: 'stroke:var(--bad);stroke-width:3;fill:none' })); });
    const qx = sx(data.Q[q * D]), qy = sy(data.Q[q * D + 1]);
    map.append(S('rect', { x: qx - 7, y: qy - 7, width: 14, height: 14, transform: `rotate(45 ${qx} ${qy})`, style: 'fill:var(--msg);stroke:var(--ink);stroke-width:2' }));
    mapNote.replaceChildren(h('b', {}, `Query ${q + 1} of ${NQ}: `), `${seen.length} points examined (blue), ${found.length} true neighbours found (rings), ${missed.length} missed (crosses). `,
      h('small', {}, D > 2 ? `The map shows only the first 2 of ${D} numbers, so points that look far apart can be near.` : 'With 2 numbers the map is the whole truth.'));

    const pc = (cur.recall * 100).toFixed(1), times = (n / cur.work);
    const speed = times >= 1.5 ? `does about ${times.toFixed(times < 10 ? 1 : 0)} times less work than checking every point` : 'does almost as much work as checking every point';
    const ceiling = Math.max(...idx.sweep.map(s => s.recall));
    let tone = 'ok', text = `With M ${mS.value} and ef ${efS.value}, the search ${speed} and finds ${pc}% of the true top 10.`;
    if (cur.recall < 0.9) { tone = 'bad'; text += ` About ${Math.round((1 - cur.recall) * 10)} of every 10 best matches never come back, and nothing in the result says so. ` + (ceiling < 0.9 ? `Raising ef will not save this index: even ef 200 finds only ${(ceiling * 100).toFixed(1)}%. The graph has too few links, so raise M.` : 'Raise ef and watch the yellow diamond climb the curve.'); }
    else if (cur.recall < 0.99) { tone = 'msg'; text += ' Good, not perfect. Whether that is enough depends on what a missed match costs you. Raising ef can buy recall with time; raising M can buy it with memory and a rebuild.'; }
    else if (times < 3) text += ' Recall is near perfect because the search touches a large share of the data, so the index buys you little. On a collection this small, an exact scan is simpler and never wrong.';
    else text += ' Near-perfect recall at a fraction of the work: this is the bargain an approximate index offers.' + (n > 500 ? ' Try 500 points to see the advantage shrink.' : ' But checking all 500 points would also be instant, so the index is hardly worth having here.');
    if (!lay.checked) text += ' Upper layers are off, so every search starts at the first point inserted and walks across the base layer.';
    end.replaceChildren(ui.verdict(tone, text));
  }

  root.append(
    h('p', {}, 'This builds a real HNSW graph in your browser, runs 60 test queries through it, and compares each result with an exact scan. The points are invented; the recall and the work are measured.'),
    h('div', { class: 'cols' }, h('div', {}, mS.el, efS.el, lay.el), h('div', {}, nC.el, dC.el)),
    stats,
    h('div', { class: 'cols', style: { marginTop: '1rem' } },
      h('div', {}, h('p', { style: { margin: '0 0 .3rem' } }, h('b', {}, 'Recall against work'), ' (yellow diamond: your ef; blue dots: other ef values; green square: exact)'), curve),
      h('div', {}, map, mapNote, h('div', { class: 'row', style: { marginTop: '.6rem' } }, ui.button('Show another query', () => { qi++; draw(); })))),
    end,
    h('p', {}, h('small', {}, `Simplified: tiny data, straight-line distance (for unit vectors this ranks the same as cosine), build setting ef_construction fixed at ${EFC}, and the plain "keep the closest links" rule instead of the paper's diversity rule, so with few links it can miss more than a real library does. Work is counted in distance computations, not milliseconds, because real speed also depends on memory and hardware.`)));
  draw();
});
