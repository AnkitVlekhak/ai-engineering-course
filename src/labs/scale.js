/* Lab 1: one line, several workers. A seeded discrete-event simulation of ten minutes of traffic. */
Course.lab('scale-queue', (root, ui) => {
  const { h } = ui;
  const NS = 'http://www.w3.org/2000/svg';
  const s = (tag, attrs, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v); e.append(...kids); return e; };
  const SPAN = 600, PATIENCE = 10, CAP = 30;
  const pct = (xs, p) => xs.length ? xs[Math.max(0, Math.ceil(xs.length * p / 100) - 1)] : 0;
  const sec = v => v >= 100 ? Math.round(v) + ' s' : v.toFixed(1) + ' s';

  /* policy: 'all' everyone waits; 'cap' refuse when `workers` people already wait; 'stale' skip a job whose user has left */
  function simulate(rate, service, workers, policy, varies, seed) {
    const rnd = ui.rng(seed), exp = m => -Math.log(1 - rnd()) * m;
    const free = Array(workers).fill(0), starts = [], line = [];
    let now = 0, refused = 0, wasted = 0, useful = 0, head = 0, n = 0, busy = 0;
    const times = [], spans = [];
    while (true) {
      now += exp(1 / rate); if (now >= SPAN) break;
      const work = varies ? exp(service) : service;           // drawn for every arrival, so policies see the same traffic
      n++;
      while (head < starts.length && starts[head] <= now) head++;
      if (policy === 'cap' && starts.length - head >= workers) { refused++; continue; }
      let k = 0; for (let i = 1; i < workers; i++) if (free[i] < free[k]) k = i;
      const start = Math.max(now, free[k]);
      if (policy === 'stale' && start - now > PATIENCE) { refused++; spans.push([now, now + PATIENCE]); continue; }
      const end = start + work; free[k] = end; starts.push(start); spans.push([now, start]);
      busy += Math.max(0, Math.min(end, SPAN) - Math.min(start, SPAN));
      times.push(end - now); if (end - now <= PATIENCE) useful++; else wasted++;
    }
    const step = 5; for (let t = 0; t <= SPAN; t += step) line.push(0);
    spans.forEach(([a, b]) => { for (let i = Math.ceil(a / step); i * step < b && i < line.length; i++) line[i]++; });
    times.sort((a, b) => a - b);
    return { n, refused, wasted, useful, line, busy: busy / (SPAN * workers), p50: pct(times, 50), p95: pct(times, 95) };
  }

  const stats = h('div', { class: 'cols' }), bars = h('div'), say = h('div', { 'aria-live': 'polite' });
  const curveBox = h('div', { class: 'scroll', style: { overflowX: 'auto' } }), lineBox = h('div', { class: 'scroll', style: { overflowX: 'auto' } });
  const rate = ui.slider({ label: 'New messages each second', min: 0.5, max: 8, step: 0.1, value: 3.6, format: v => (+v).toFixed(1), onInput: () => draw() });
  const service = ui.slider({ label: 'Average work for one answer', min: 0.5, max: 4, step: 0.5, value: 1, format: v => (+v).toFixed(1) + ' s', onInput: () => draw() });
  const workers = ui.slider({ label: 'Workers', min: 1, max: 16, value: 4, onInput: () => draw() });
  const policy = ui.choice('When the line grows', [['all', 'Everyone waits'], ['cap', 'Refuse early'], ['stale', 'Skip people who left']], 'all', () => draw());
  const varies = ui.toggle('Some answers take much longer than others', true, () => draw());
  const seeds = [11, 12, 13]; let seed = 5;

  function curve(sv, w, pol, vr, now) {
    const L = 56, R = 690, T = 24, B = 226, X = u => L + (u / 1.3) * (R - L), Y = v => B - Math.min(v, CAP) / CAP * (B - T);
    const g = s('svg', { viewBox: '0 0 720 276', role: 'img', 'aria-label': `Curve of p95 response time against load. At your load of ${Math.round(now.u * 100)} percent, p95 is ${sec(now.p95)}.`, style: 'display:block;width:100%;min-width:560px;height:auto' });
    [0, 10, 20, 30].forEach(v => g.append(s('line', { x1: L, x2: R, y1: Y(v), y2: Y(v), style: 'stroke:var(--rule)' }), s('text', { x: 8, y: Y(v) + 5, class: 'd-small' }, v === 30 ? '30 s+' : v + ' s')));
    [0.2, 0.4, 0.6, 0.8, 1, 1.2].forEach(u => g.append(s('text', { x: X(u), y: B + 20, class: 'd-small d-mid' }, Math.round(u * 100) + '%')));
    g.append(s('line', { x1: X(1), x2: X(1), y1: T, y2: B, style: 'stroke:var(--bad);stroke-width:2;stroke-dasharray:6 5' }), s('text', { x: X(1) + 8, y: T + 4, class: 'd-small' }, 'full'));
    const pts = [];
    for (let u = 0.1; u <= 1.301; u += 0.05) {
      const all = seeds.map(q => simulate(u * w / sv, sv, w, pol, vr, q).p95).sort((a, b) => a - b);
      pts.push(`${X(u).toFixed(1)},${Y(all[1]).toFixed(1)}`);
    }
    g.append(s('polyline', { points: pts.join(' '), style: 'fill:none;stroke:var(--info);stroke-width:3' }));
    const off = now.u > 1.3, x = X(Math.min(now.u, 1.3)), y = Y(now.p95);
    g.append(s('circle', { cx: x, cy: y, r: 8, style: 'fill:var(--msg);stroke:var(--ink);stroke-width:2' }));
    g.append(s('text', { x: x < 190 || y < T + 30 ? Math.min(x, 630) : x - 12, y: y < T + 30 ? y + 30 : y - 16, class: 'd-title', style: `text-anchor:${y < T + 30 ? 'middle' : x < 190 ? 'start' : 'end'}` }, `you: ${sec(now.p95)}${off ? ' (off the chart)' : ''}`));
    g.append(s('text', { x: (L + R) / 2, y: 268, class: 'd-small d-mid' }, 'load: work arriving, as a share of what the workers can do'));
    return g;
  }
  function lineChart(r) {
    const L = 56, R = 690, T = 16, B = 126, top = Math.max(10, ...r.line), X = i => L + i / (r.line.length - 1) * (R - L), Y = v => B - v / top * (B - T);
    const g = s('svg', { viewBox: '0 0 720 162', role: 'img', 'aria-label': `People waiting in line over ten minutes. The longest line was ${Math.max(...r.line)}.`, style: 'display:block;width:100%;min-width:560px;height:auto' });
    [0, top].forEach(v => g.append(s('line', { x1: L, x2: R, y1: Y(v), y2: Y(v), style: 'stroke:var(--rule)' }), s('text', { x: 8, y: Y(v) + 5, class: 'd-small' }, String(v))));
    g.append(s('polygon', { points: `${L},${B} ` + r.line.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ') + ` ${R},${B}`, style: 'fill:var(--msg)' }));
    [0, 2, 4, 6, 8, 10].forEach(m => g.append(s('text', { x: L + m / 10 * (R - L), y: B + 20, class: 'd-small d-mid' }, m + ' min')));
    return g;
  }
  function draw() {
    const R = +rate.value, S = +service.value, W = +workers.value, P = policy.value, V = varies.checked;
    const r = simulate(R, S, W, P, V, seed), u = R * S / W, share = x => r.n ? x / r.n : 0;
    stats.replaceChildren(ui.stat('load offered', Math.round(u * 100) + '%'), ui.stat('p50 of answers sent', sec(r.p50)), ui.stat('p95 of answers sent', sec(r.p95)), ui.stat('longest line seen', Math.max(...r.line) + ' people'));
    bars.replaceChildren(
      ui.bar('In time', share(r.useful), Math.round(share(r.useful) * 100) + '%', ''),
      ui.bar('Too late', share(r.wasted), Math.round(share(r.wasted) * 100) + '%', 'bad'),
      ui.bar('Refused', share(r.refused), Math.round(share(r.refused) * 100) + '%', 'msg'));
    curveBox.replaceChildren(curve(S, W, P, V, { u, p95: r.p95 })); lineBox.replaceChildren(lineChart(r));
    const follow = () => { curveBox.scrollLeft = (56 + Math.min(u, 1.3) / 1.3 * 634) / 720 * curveBox.scrollWidth - curveBox.clientWidth * 0.6; }; // keep the marker in view on a phone
    follow(); requestAnimationFrame(follow);
    const late = Math.round(share(r.wasted) * 100), ref = Math.round(share(r.refused) * 100), good = Math.round(share(r.useful) * 100);
    let tone, text;
    if (u >= 1 && P === 'all') { tone = 'bad'; text = `Work arrives ${u > 1.001 ? 'faster than' : 'as fast as'} ${W} worker${W > 1 ? 's' : ''} can finish it, so ${u > 1.001 ? 'the line keeps growing' : 'the line has no steady length'}. ${late}% of answers come after the user has left, and the workers were busy making them. Now try "Refuse early" with the same traffic.`; }
    else if (u >= 1) { tone = 'msg'; text = `Still too much traffic, and nothing can serve everyone. With this policy ${good}% get an answer in time and ${ref}% are turned away. ${P === 'cap' ? 'Those who are refused know at once.' : 'Those who are skipped waited 10 seconds first, so a short line is kinder.'} Only more capacity or less work per answer fixes the rest.`; }
    else if (r.p95 > 4 * S && P === 'all') { tone = 'msg'; text = `The workers have spare time (${Math.round((1 - u) * 100)}% on average), yet p95 is ${(r.p95 / S).toFixed(1)} times the average work. The extra is bad luck: arrivals bunch up${V ? ' and some answers are long' : ''}. Add one worker and watch the point slide down the curve.`; }
    else if (P === 'stale' && r.p95 > 4 * S) { tone = 'msg'; text = `Skipping people who left (${ref}% here) helps only after they have waited 10 seconds, so p95 is still ${sec(r.p95)}. Try "Refuse early": it acts while the line is still short.`; }
    else if (P === 'cap' && ref > 0) { tone = 'ok'; text = `A short line keeps p95 at ${sec(r.p95)}. The price is that ${ref}% are refused during bursts, even though the workers are not full on average.`; }
    else { tone = 'ok'; text = `There is room for bad luck here: p95 is ${sec(r.p95)} for ${S.toFixed(1)} s of average work. Raise the traffic slowly and watch where the curve bends.`; }
    say.replaceChildren(ui.verdict(tone, text));
  }
  root.append(h('div', { class: 'cols' }, h('div', {}, rate.el, service.el, workers.el), h('div', {}, h('p', {}, h('b', {}, 'When the line grows')), policy.el, h('div', { class: 'row' }, varies.el), h('div', { class: 'row' }, ui.button('New random traffic', () => { seed = seed * 31 % 9973 + 1; draw(); })))),
    stats, h('h4', {}, 'How p95 changes with load'), curveBox, h('h4', {}, 'People waiting in line'), lineBox, h('h4', {}, 'What happened to every message'), bars, say,
    h('p', {}, h('small', {}, 'Simplified: ten minutes that start empty, one shared line, equal workers. Users leave after 10 seconds, but the server does not notice unless you choose "Skip people who left". "Refuse early" allows as many waiting as there are workers. The curve shows the middle of three runs.')));
  draw();
});

/* Lab 2: three checks for each message, on one shared thread pool or on separate pools with the same number of threads. */
Course.lab('scale-pools', (root, ui) => {
  const { h } = ui;
  const NS = 'http://www.w3.org/2000/svg';
  const s = (tag, attrs, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v); e.append(...kids); return e; };
  const LIMIT = 4, QUICK = 0.04, KINDS = ['spam', 'abuse', 'links'];

  /* A job that is still queued at the limit is cancelled. A job that is running at the limit keeps its thread until it ends. */
  function simulate(users, slow, pools) {
    const threads = [], owner = {};
    pools.forEach(p => { const ids = []; for (let i = 0; i < p.size; i++) { ids.push(threads.length); threads.push({ free: 0, jobs: [], label: p.label }); } p.kinds.forEach(k => { owner[k] = ids; }); });
    const lost = { spam: 0, abuse: 0, links: 0 };
    let checked = 0;
    for (let i = 0; i < users; i++) {
      let safe = true;
      for (const k of KINDS) {
        const best = owner[k].reduce((a, b) => threads[b].free < threads[a].free - 1e-9 ? b : a), t = threads[best];
        const start = t.free, end = start + (k === 'links' ? slow : QUICK);
        const ok = end <= LIMIT + 1e-9; if (start < LIMIT) { t.free = end; t.jobs.push([k, start, end]); }
        if (!ok) { lost[k]++; if (k !== 'links') safe = false; }
      }
      checked += safe;
    }
    return { threads, lost, checked };
  }
  function chart(r, name, max) {
    const L = 96, R = 690, T = 12, ROW = 24, n = r.threads.length, B = T + n * ROW, X = t => L + Math.min(t, max) / max * (R - L);
    const g = s('svg', { viewBox: `0 0 720 ${B + 44}`, role: 'img', 'aria-label': `${name}: what each of ${n} threads does over ${max} seconds.`, style: 'display:block;width:100%;min-width:500px;height:auto' });
    r.threads.forEach((t, i) => {
      const y = T + i * ROW;
      g.append(s('text', { x: 4, y: y + 16, class: 'd-small' }, t.label), s('line', { x1: L, x2: R, y1: y + 11, y2: y + 11, style: 'stroke:var(--rule)' }));
      t.jobs.forEach(([k, a, b]) => { const w = Math.max(1.6, X(b) - X(a) - 1); g.append(s('rect', { x: X(a).toFixed(1), y: k === 'links' ? y + 3 : y + 1, width: w.toFixed(1), height: k === 'links' ? 16 : 20, style: `fill:var(--${k === 'links' ? 'msg' : 'ok'})` })); });
    });
    g.append(s('line', { x1: X(LIMIT), x2: X(LIMIT), y1: 2, y2: B + 6, style: 'stroke:var(--bad);stroke-width:2;stroke-dasharray:6 5' }), s('text', { x: X(LIMIT) + 6, y: B + 38, class: 'd-small', style: 'text-anchor:end' }, 'every check gives up here: 4 s'));
    for (let v = 0; v <= max; v += max > 8 ? 2 : 1) g.append(s('text', { x: X(v), y: B + 21, class: 'd-small d-mid' }, v + ' s'));
    return g;
  }
  const users = ui.slider({ label: 'Messages at the same moment', min: 1, max: 60, value: 30, onInput: () => draw() });
  const slow = ui.slider({ label: 'One link check takes', min: 0.1, max: 8, step: 0.1, value: 1.5, format: v => (+v).toFixed(1) + ' s', onInput: () => draw() });
  const size = ui.slider({ label: 'Threads in total', min: 3, max: 32, value: 6, onInput: () => draw() });
  const out = h('div'), say = h('div', { 'aria-live': 'polite' });
  const panel = (title, r, n, note, max) => {
    const box = h('div', { class: 'scroll', style: { overflowX: 'auto' } }); box.append(chart(r, title, max));
    const bar = (label, k, tone) => ui.bar(label, r.lost[k] / n, `${r.lost[k]} of ${n}`, r.lost[k] ? tone : 'mute');
    return h('div', {}, h('h4', {}, title), h('p', {}, h('small', {}, note)), box,
      h('p', {}, h('b', {}, 'Checks lost')), bar('Spam', 'spam', 'bad'), bar('Abuse', 'abuse', 'bad'), bar('Links', 'links', 'msg'));
  };
  function draw() {
    const n = +users.value, p = +slow.value, w = +size.value, q = Math.max(1, Math.floor(w / 4)), rest = w - 2 * q;
    const shared = simulate(n, p, [{ size: w, kinds: KINDS, label: 'shared' }]);
    const split = simulate(n, p, [{ size: q, kinds: ['spam'], label: 'spam' }, { size: q, kinds: ['abuse'], label: 'abuse' }, { size: rest, kinds: ['links'], label: 'links' }]);
    const max = Math.min(13, Math.max(6, Math.ceil(Math.max(...shared.threads.concat(split.threads).map(t => t.free)))));
    out.replaceChildren(
      h('p', {}, h('span', { class: 'pill is-ok' }, 'Tall and thin: spam or abuse check'), ' ', h('span', { class: 'pill is-msg' }, 'Wide: link check')),
      panel(`One shared pool, ${w} threads`, shared, n, 'The simple layout: every check stands in the same line.', max),
      panel(`Separate pools, ${q} + ${q} + ${rest} threads`, split, n, 'Same number of threads, divided by job.', max));
    const a = n - shared.checked, b = n - split.checked, m = c => `${c} message${c === 1 ? '' : 's'}`, extra = split.lost.links - shared.lost.links;
    let tone, text;
    if (a) { tone = 'bad'; text = `With one pool, ${m(a)} went on without a finished spam or abuse check, although such a check needs only 0.04 s. They were stuck behind link checks. With separate pools: ${b}. ${extra > 0 ? `The price is ${extra} more lost link checks. You can show those addresses as plain text.` : 'The link checks did not get worse.'} Separate pools do not make the slow thing fast. They stop it from taking the others down.`; }
    else if (shared.lost.links || split.lost.links) { tone = 'msg'; text = `The quick checks survive in both layouts, but link checks are being lost.${extra > 0 ? ` Separate pools lose ${extra} more of them, because fewer threads are left for links. That is the price of the wall.` : ''} Add messages or make link checks slower and see which layout loses quick checks first.`; }
    else { tone = 'ok'; text = 'Nothing is lost in either layout, so a quiet test would not show you the difference. Make one link check slower.'; }
    say.replaceChildren(ui.verdict(tone, text));
  }
  root.append(h('div', { class: 'cols' }, h('div', {}, users.el, slow.el), h('div', {}, size.el)), out, say,
    h('p', {}, h('small', {}, 'Simplified: all messages arrive at once, spam and abuse checks take 0.04 s each, and every check has a 4 second limit. A check that is already running when the limit comes keeps its thread until it ends.')));
  draw();
});
