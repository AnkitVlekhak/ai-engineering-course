/* Lab 1: Wilson interval explorer. The same formula as evalkit.py, plus a repeated-exam simulation. */
Course.lab('evals-wilson', (root, ui) => {
  const { h } = ui, NS = 'http://www.w3.org/2000/svg', Z = 1.96;
  const s = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; };
  const pct = x => { const v = Math.round(x * 1000) / 10; return (v % 1 ? v.toFixed(1) : v.toFixed(0)) + '%'; };
  function wilson(k, n) {
    const p = k / n, d = 1 + Z * Z / n, c = (p + Z * Z / (2 * n)) / d, m = Z * Math.sqrt(p * (1 - p) / n + Z * Z / (4 * n * n)) / d;
    return [Math.max(0, c - m), Math.min(1, c + m)];
  }
  const naive = (k, n) => { const p = k / n, m = Z * Math.sqrt(p * (1 - p) / n); return [Math.max(0, p - m), Math.min(1, p + m)]; };
  /* smallest n whose lower bound reaches the floor if the pass rate stays p */
  function needed(p, floor) {
    if (p <= floor) return null;
    let lo = 1, hi = 1; while (wilson(p * hi, hi)[0] < floor && hi < 1e7) hi *= 2;
    if (hi >= 1e7) return null;
    while (lo < hi) { const m = (lo + hi) >> 1; wilson(p * m, m)[0] >= floor ? hi = m : lo = m + 1; }
    return lo;
  }

  let rate = 1, seed = 1;
  const total = ui.slider({ label: 'Cases in the test', min: 1, max: 400, value: 40, onInput: n => { passInput.max = n; passed.set(Math.round(rate * n)); draw(); } });
  const passed = ui.slider({ label: 'Cases that passed', min: 0, max: 400, value: 40, onInput: k => { rate = k / total.value; draw(); } });
  const passInput = passed.el.querySelector('input'); passInput.max = 40; passed.set(40);
  const floor = ui.slider({ label: 'The pass rate you need', min: 50, max: 99, value: 95, format: v => v + '%', onInput: () => draw() });
  const set = (k, n) => { rate = k / n; total.set(n); passInput.max = n; passed.set(k); draw(); };
  const presets = h('div', { class: 'row', role: 'group', 'aria-label': 'Invented example results' },
    ui.button('40 of 40 (written by the team)', () => set(40, 40)), ui.button('12 of 30 (written by customers)', () => set(12, 30)),
    ui.button('3 of 3 (a demo)', () => set(3, 3)), ui.button('190 of 200', () => set(190, 200)));
  const pic = h('div'), stats = h('div', { class: 'cols' }), end = h('div');

  const width = () => Math.max(270, Math.min(820, pic.clientWidth || 700));
  function axis(svg, W, x, y) {
    svg.append(s('path', { class: 'd-line', d: `M${x(0)} ${y}H${x(1)}` }));
    for (const t of W < 430 ? [0, .5, 1] : [0, .2, .4, .6, .8, 1]) svg.append(s('path', { class: 'd-line', d: `M${x(t)} ${y}v6` }), s('text', { class: 'd-mid d-small', x: x(t), y: y + 22 }, t * 100 + '%'));
  }
  function draw() {
    const n = total.value, k = Math.min(passed.value, n), p = k / n, [lo, hi] = wilson(k, n), [a, b] = naive(k, n), f = floor.value / 100;
    const W = width(), x = v => 24 + v * (W - 48);
    const svg = s('svg', { viewBox: `0 0 ${W} 178`, width: '100%', role: 'img', 'aria-label': `${k} of ${n} passed. Wilson 95 percent interval ${pct(lo)} to ${pct(hi)}. Simple formula ${pct(a)} to ${pct(b)}. Needed ${pct(f)}.` });
    const tone = lo >= f ? 'd-ok' : hi < f ? 'd-bad' : 'd-msg';
    svg.append(s('text', { x: 24, y: 18 }, 'Wilson interval'),
      s('rect', { class: 'd-box ' + tone, x: x(lo), y: 28, width: Math.max(3, x(hi) - x(lo)), height: 26 }),
      s('circle', { cx: x(p), cy: 41, r: 6, style: 'fill:var(--ink)' }),
      s('text', { x: 24, y: 82 }, W < 430 ? 'Simple textbook formula' : 'Simple textbook formula (breaks near 0% and 100%)'),
      s('rect', { class: 'd-box', x: x(a), y: 92, width: Math.max(3, x(b) - x(a)), height: 14 }),
      s('path', { class: 'd-line bad d-dash', d: `M${x(f)} 22V126` }));
    axis(svg, W, x, 128);
    svg.append(s('text', { class: 'd-small ' + (f > .75 ? '' : 'd-mid'), x: f > .75 ? x(f) - 4 : x(f), y: 172, 'text-anchor': f > .75 ? 'end' : 'middle' }, 'dashed line: the ' + pct(f) + ' you need'));
    pic.replaceChildren(svg);
    stats.replaceChildren(ui.stat('observed score', pct(p)), ui.stat('range of believable true rates', pct(lo) + ' to ' + pct(hi)));
    const nn = needed(p, f), worst = 1 - lo;
    let t, msg;
    if (lo >= f) { t = 'ok'; msg = `Even the low end, ${pct(lo)}, reaches the ${pct(f)} you need. This test supports the claim, for messages like the ones in the test.`; }
    else if (hi < f) { t = 'bad'; msg = `Even the high end, ${pct(hi)}, is below ${pct(f)}. ${n < 20 ? 'That rules the claim out, but so few cases cannot say how good the system really is.' : 'You do not need more cases. You need a better system.'}`; }
    else if (p > f) { t = 'msg'; msg = `Not proven. The score is above ${pct(f)}, but the real rate could be ${pct(lo)}. ${nn ? `At the same score you would need about ${nn.toLocaleString('en-US')} cases to prove it.` : 'The score is so close to what you need that even 10 million cases at this score would not prove it.'}`; }
    else if (Math.abs(p - f) < 1e-9) { t = 'msg'; msg = `Not proven. The score is exactly ${pct(f)}, so the true rate is about as likely to be below it as above. More cases at this score will never settle it.`; }
    else { t = 'msg'; msg = `Not proven. The score is below what you need, but the test is too small to rule out ${pct(hi)}.`; }
    if (k === n) msg += ` A perfect score still allows a real failure rate of up to ${pct(worst)}${worst > .02 && worst <= .5 ? `, about 1 in ${Math.max(2, Math.round(1 / worst))}` : ''}.`;
    end.replaceChildren(ui.verdict(t, msg)); drawRuns();
  }

  /* exact chance that the Wilson interval contains the true rate t, summed over every possible score */
  function coverage(n, t) {
    let logC = 0, sum = 0;
    for (let k = 0; k <= n; k++) {
      if (k) logC += Math.log((n - k + 1) / k);
      const [lo, hi] = wilson(k, n);
      if (lo <= t && t <= hi) sum += Math.exp(logC + k * Math.log(t) + (n - k) * Math.log(1 - t));
    }
    return Math.min(1, sum);
  }

  /* second part: one system with a known true rate, tested 20 times */
  const truth = ui.slider({ label: 'True pass rate of an imaginary system', min: 50, max: 99, value: 80, format: v => v + '%', onInput: () => drawRuns() });
  const pic2 = h('div'), out2 = h('div');
  function drawRuns() {
    const n = total.value, t = truth.value / 100, rnd = ui.rng(seed * 7919), W = width(), x = v => 24 + v * (W - 48), rows = [];
    for (let i = 0; i < 20; i++) { let k = 0; for (let j = 0; j < n; j++) k += rnd() < t; rows.push([k, ...wilson(k, n)]); }
    const svg = s('svg', { viewBox: `0 0 ${W} 270`, width: '100%', role: 'img', 'aria-label': `Twenty repeated tests of the same system with ${n} cases each, drawn as intervals around a dashed line at the true rate.` });
    svg.append(s('path', { class: 'd-line d-dash', d: `M${x(t)} 4V236` }));
    rows.forEach(([k, lo, hi], i) => {
      const y = 12 + i * 11.4, hit = lo <= t && t <= hi;
      svg.append(s('path', { class: 'd-line ' + (hit ? 'ok' : 'bad'), 'stroke-width': 3, d: `M${x(lo)} ${y}H${x(hi)}` }),
        hit ? s('circle', { cx: x(k / n), cy: y, r: 4, style: 'fill:var(--ok)' }) : s('path', { class: 'd-line bad', d: `M${x(k / n) - 5} ${y - 5}l10 10m0-10l-10 10` }));
    });
    axis(svg, W, x, 238); pic2.replaceChildren(svg);
    const sc = rows.map(r => r[0] / n), min = Math.min(...sc), max = Math.max(...sc), hits = rows.filter(r => r[1] <= t && t <= r[2]).length;
    out2.replaceChildren(ui.verdict('info', `The system never changed, ${min === max ? `and all 20 tests scored ${pct(min)}` : `yet its score moved between ${pct(min)} and ${pct(max)}`} with ${n} ${n === 1 ? 'case' : 'cases'}. ${hits} of 20 intervals contain the true rate${hits < 20 ? '. The ones drawn with a cross missed it, and in real life nobody tells you which ones those are' : ''}. Over many tests with these settings, ${pct(coverage(n, t))} would contain it.${coverage(n, t) < .92 ? ' That is below the promised 95%, because there are too few cases for this true rate.' : ' The method aims for about 95%.'}`));
  }
  root.append(presets, h('div', { class: 'cols' }, h('div', {}, total.el, passed.el), h('div', {}, floor.el)), pic, stats, end,
    h('h4', {}, 'Now give the same exam 20 times'), h('p', {}, 'Each line below is a new random test with the number of cases you chose above. The dashed line is the truth, which you never see in real life.'),
    truth.el, h('div', { class: 'row' }, ui.button('Draw 20 new tests', () => { seed++; drawRuns(); }, true)), pic2, out2,
    h('p', {}, h('small', {}, 'Simplified: every case is independent and equally hard. Real test sets often hold near-copies of one question, which makes the true uncertainty larger.')));
  let last = 0; new ResizeObserver(() => { const w = pic.clientWidth; if (w && w !== last) { last = w; draw(); } }).observe(root);
  draw();
});

/* Lab 2: a judge against human labels. All counts come from two score curves and one cut-off. */
Course.lab('evals-judge', (root, ui) => {
  const { h } = ui, NS = 'http://www.w3.org/2000/svg', N = 200, SD = 12, MID = 30;
  const s = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; };
  const pct = x => (x * 100).toFixed(0) + '%';
  /* normal quantile by bisection on a standard approximation of the normal curve area */
  const cdf = z => { const t = 1 / (1 + .2316419 * Math.abs(z)), d = .39894228 * Math.exp(-z * z / 2), q = d * t * (.31938153 + t * (-.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return z > 0 ? 1 - q : q; };
  const quant = p => { let a = -6, b = 6; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; cdf(m) < p ? a = m : b = m; } return a; };
  const curve = (n, mean) => Array.from({ length: n }, (_, i) => Math.max(0, Math.min(100, mean + SD * quant((i + .5) / n))));

  const bad = ui.slider({ label: 'Answers the human marked bad', min: 2, max: 100, step: 2, value: 10, format: v => `${v} of ${N}`, onInput: draw });
  const skill = ui.slider({ label: 'How well the judge tells good from bad', min: 0, max: 4, step: .25, value: 2, format: v => v === 0 ? 'pure guessing' : v < 1.5 ? 'weak' : v < 2.75 ? 'fair' : 'strong', onInput: draw });
  const cut = ui.slider({ label: 'Mark as bad when suspicion reaches', min: 0, max: 101, value: 101, format: v => v > 100 ? 'never' : String(v), onInput: draw });
  const set = (b, k, c) => { bad.set(b); skill.set(k); cut.set(c); draw(); };
  const presets = h('div', { class: 'row', role: 'group', 'aria-label': 'Example judges' }, ui.button('Always says pass', () => set(10, 2, 101)), ui.button('Nervous', () => set(10, 2, 30)),
    ui.button('In between', () => set(10, 2, 50)), ui.button('Guessing', () => set(100, 0, 30)), ui.button('Strong', () => set(10, 4, 57)));
  const pic = h('div'), table = h('div', { class: 'tablewrap' }), stats = h('div', { class: 'cols' }), end = h('div');

  function draw() {
    const nb = bad.value, B = curve(nb, MID + SD * skill.value), G = curve(N - nb, MID), c = cut.value;
    const tp = B.filter(x => x >= c).length, fn = nb - tp, fp = G.filter(x => x >= c).length, tn = N - nb - fp;
    const obs = (tp + tn) / N, luck = (nb * (tp + fp) + (N - nb) * (fn + tn)) / N ** 2, kappa = luck < 1 ? (obs - luck) / (1 - luck) : 0;
    const recall = tp / nb, prec = tp + fp ? tp / (tp + fp) : null;
    /* picture: good answers grow up, bad answers grow down */
    const W = Math.max(270, Math.min(820, pic.clientWidth || 700)), x = v => 16 + v / 100 * (W - 32), bins = 25, w = (W - 32) / bins, mid = 128;
    const hist = a => { const b = Array(bins).fill(0); a.forEach(v => b[Math.min(bins - 1, Math.floor(v / 4))]++); return b; }, hg = hist(G), hb = hist(B);
    const ug = 90 / Math.max(...hg), ub = 60 / Math.max(...hb);
    const svg = s('svg', { viewBox: `0 0 ${W} 244`, width: '100%', role: 'img', 'aria-label': `Suspicion scores. ${N - nb} good answers above the line, ${nb} bad answers below it. The judge flags ${tp} bad and ${fp} good answers.` });
    hg.forEach((v, i) => v && svg.append(s('rect', { class: 'd-box d-ok', x: 16 + i * w + 1, y: mid - Math.max(4, v * ug), width: w - 2, height: Math.max(4, v * ug), style: 'rx:1px;stroke-width:1' })));
    hb.forEach((v, i) => v && svg.append(s('rect', { class: 'd-box d-bad', x: 16 + i * w + 1, y: mid, width: w - 2, height: Math.max(5, v * ub), style: 'rx:1px;stroke-width:1' })));
    svg.append(s('path', { class: 'd-line', d: `M16 ${mid}H${W - 16}` }), s('text', { x: 16, y: 18 }, 'Up: human says good'), s('text', { x: 16, y: 212 }, W < 430 ? 'Down: human says bad (own scale)' : 'Down: human says bad (own scale, so that few answers stay visible)'),
      s('text', { class: 'd-small', x: 16, y: 236 }, 'not suspicious'), s('text', { class: 'd-small', x: W - 16, y: 236, 'text-anchor': 'end' }, 'very suspicious'));
    if (c <= 100) svg.append(s('path', { class: 'd-line msg', 'stroke-width': 4, d: `M${x(c)} 28V194` }), s('text', { x: x(c) + (c > 60 ? -8 : 8), y: 40, 'text-anchor': c > 60 ? 'end' : 'start' }, W < 430 ? 'flagged →' : 'judge flags everything right of here'));
    pic.replaceChildren(svg);
    const td = (cls, v, t) => h('td', { class: cls }, h('b', {}, v), ' ' + t);
    table.replaceChildren(h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Judge: bad'), h('th', {}, 'Judge: good'))),
      h('tbody', {}, h('tr', {}, h('th', {}, 'Human: bad'), td('is-ok', tp, 'found'), td('is-bad', fn, 'missed')), h('tr', {}, h('th', {}, 'Human: good'), td('is-msg', fp, 'false alarms'), td('is-ok', tn, 'passed')))));
    stats.replaceChildren(ui.stat('raw agreement', pct(obs)), ui.stat('kappa (agreement beyond luck)', kappa.toFixed(2).replace('-0.00', '0.00')), ui.stat('recall: bad answers found', pct(recall)), ui.stat('precision: alarms that are real', prec == null ? 'no alarms' : pct(prec)));
    let t, m;
    if (tp + fp === 0) { t = 'bad'; m = `This judge agrees with the human ${pct(obs)} of the time and has found none of the ${nb} bad answers. Kappa is 0 because "always pass" needs no judgement at all.`; }
    else if (tp + fp === N) { t = 'bad'; m = `This judge marks every answer as bad. It finds all ${nb} bad ones, but it sorts nothing, so a person must still read all ${N}. Kappa is 0. Raise the cut-off.`; }
    else if (skill.value === 0) { t = 'bad'; m = `The two groups have the same scores, so the judge is guessing. It agrees ${pct(obs)} of the time, and all of that is luck. Moving the cut-off cannot fix this. Only a better judge can.`; }
    else if (recall < .7) { t = 'bad'; m = `The judge misses ${fn} of ${nb} bad answers, yet agreement still reads ${pct(obs)}. Lower the cut-off and watch what you pay in false alarms.`; }
    else if (prec < .5) { t = 'msg'; m = `It finds ${tp} of ${nb} bad answers, but ${fp} of its ${tp + fp} alarms are false. That can be right for a safety review queue. It is a poor quality score, because it reports ${pct((tp + fp) / N)} bad when humans say ${pct(nb / N)}.`; }
    else { t = kappa >= .8 ? 'ok' : 'info'; m = `It finds ${tp} of ${nb} bad answers with ${fp} false ${fp === 1 ? 'alarm' : 'alarms'}. ${kappa >= .8 ? 'This judge is close to the human.' : 'Usable for spotting trends. Read the disagreements before you let it block a release.'}${nb < 20 ? ` But recall rests on only ${nb} bad answers, so its interval is wide. Collect more bad ones.` : ''}`; }
    end.replaceChildren(ui.verdict(t, m));
  }
  root.append(presets, h('div', { class: 'cols' }, h('div', {}, bad.el, skill.el), h('div', {}, cut.el)), pic, table, stats, end,
    h('p', {}, h('small', {}, 'Simplified: 200 invented answers whose suspicion scores follow two bell curves. A real judge that only says pass or fail has no visible cut-off, but its prompt sets one.')));
  let last = 0; new ResizeObserver(() => { const w = pic.clientWidth; if (w && w !== last) { last = w; draw(); } }).observe(root);
  draw();
});
