(() => {
const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; };
const pct = (x, d = 1) => (x * 100).toFixed(d) + '%';
const STATS = { gridTemplateColumns: 'repeat(auto-fit,minmax(8rem,1fr))' }, GAP = { style: { margin: '1.2rem 0 .4rem' } };
const num = x => Math.round(x).toLocaleString('en-US');

/* ---------- canary: honest binomial draws, Newcombe interval ---------- */
const Z = 1.96;
function gauss(r) { return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()); }
function binom(n, p, r) {
  if (p > .5) return n - binom(n, 1 - p, r);
  if (n * p > 30) return Math.max(0, Math.min(n, Math.round(n * p + gauss(r) * Math.sqrt(n * p * (1 - p)))));
  let k = 0, q = Math.pow(1 - p, n), u = r();
  while (u > q && k < n) { u -= q; q *= (n - k) / (k + 1) * p / (1 - p); k++; }
  return k;
}
function wilson(k, n) { const p = k / n, d = 1 + Z * Z / n, m = (p + Z * Z / (2 * n)) / d, w = Z / d * Math.sqrt(p * (1 - p) / n + Z * Z / (4 * n * n)); return [p, m - w, m + w]; }
function diff(ok, on, nk, nn) { const [q, ql, qu] = wilson(ok, on), [p, pl, pu] = wilson(nk, nn); return [p - q - Math.hypot(p - pl, qu - q), p - q + Math.hypot(pu - p, q - ql)]; }
function canary(c, r) {
  const nn = Math.max(1, Math.round(c.perDay * c.share)), on = Math.max(1, c.perDay - nn);
  let nk = 0, ok = 0;
  for (let d = 1; d <= c.days; d++) {
    nk += binom(nn, c.now, r); ok += binom(on, c.old, r);
    if (!c.peek && d < c.days) continue;
    const [lo, hi] = diff(ok, on * d, nk, nn * d);
    if (lo > 0) return { lo, hi, day: d, call: 'back' };
    if (d === c.days) return { lo, hi, day: d, call: hi < c.accept ? 'go' : 'wait' };
  }
}

Course.lab('operate-canary', (root, ui) => {
  const { h } = ui; let seed = 7;
  const redraw = () => draw();
  const old = ui.slider({ label: 'Bad answers now', min: 1, max: 20, value: 4, format: v => v + '%', onInput: redraw });
  const now = ui.slider({ label: 'Bad answers with the new version (in real life you cannot see this)', min: 1, max: 40, value: 6, format: v => v + '%', onInput: redraw });
  const share = ui.slider({ label: 'People who get the new version', min: 1, max: 50, value: 5, format: v => v + '%', onInput: redraw });
  const vol = ui.slider({ label: 'Answers per day', min: 200, max: 20000, step: 200, value: 1000, format: num, onInput: redraw });
  const days = ui.slider({ label: 'Days', min: 1, max: 14, value: 2, onInput: redraw });
  const acc = ui.slider({ label: 'Extra bad answers you would accept', min: .5, max: 5, step: .5, value: 1, format: v => '+' + v + '%', onInput: redraw });
  const peek = ui.toggle('Look every day and roll back at the first alarm', false, redraw);
  const out = h('div');
  function plot(runs, accept) {
    const M = Math.min(1, Math.max(.02, ...runs.flatMap(x => [Math.abs(x.lo), Math.abs(x.hi)]))) * 1.06, W = 340, X = v => 8 + (Math.max(-M, Math.min(M, v)) + M) / (2 * M) * (W - 16);
    const v = s('svg', { viewBox: `0 0 ${W} 262`, role: 'img', 'aria-label': `Twenty possible canaries. Each line is the 95% range of the measured change in bad answers. ${runs.filter(x => x.call === 'back').length} say roll back, ${runs.filter(x => x.call === 'go').length} say continue, ${runs.filter(x => x.call === 'wait').length} cannot decide.` });
    v.style.cssText = 'display:block;width:100%;max-width:440px';
    v.append(s('line', { x1: X(0), x2: X(0), y1: 20, y2: 240, class: 'd-line' }), s('line', { x1: X(accept), x2: X(accept), y1: 20, y2: 240, class: 'd-line msg d-dash' }));
    v.append(s('text', { x: X(0) - 5, y: 13, class: 'd-small', 'text-anchor': 'end' }, 'no change'), s('text', { x: X(accept) + 5, y: 13, class: 'd-small' }, 'accepted limit'));
    runs.forEach((x, i) => {
      const y = 28 + i * 11, col = { back: 'var(--bad)', go: 'var(--ok)', wait: 'var(--soft)' }[x.call];
      v.append(s('line', { x1: X(x.lo), x2: X(x.hi), y1: y, y2: y, stroke: col, 'stroke-width': x.call === 'wait' ? 2 : 5 }));
    });
    v.append(s('text', { x: 8, y: 257, class: 'd-small' }, 'better'), s('text', { x: W - 8, y: 257, class: 'd-small', 'text-anchor': 'end' }, 'worse'));
    return v;
  }
  function draw() {
    const c = { old: old.value / 100, now: now.value / 100, share: share.value / 100, perDay: vol.value, days: days.value, accept: acc.value / 100, peek: peek.checked };
    const r = ui.rng(seed), all = Array.from({ length: 600 }, () => canary(c, r));
    const f = k => all.filter(x => x.call === k).length / all.length, back = f('back'), go = f('go'), wait = f('wait');
    const ran = all.reduce((a, x) => a + x.day, 0) / all.length, nn = Math.round(c.perDay * c.share) * ran, gap = c.now - c.old;
    const need = g => (1.96 + .84) ** 2 * (c.old * (1 - c.old) * c.share / (1 - c.share) + c.now * (1 - c.now)) / (g * g);
    const worse = gap > c.accept + 1e-9, small = gap > 1e-9 && !worse;
    let tone, text;
    if (worse && back >= .8) { tone = 'ok'; text = `The new version is worse, and ${pct(back, 0)} of canaries catch it. You can trust this canary for a problem of this size.`; }
    else if (worse) { const n = need(gap), d = Math.max(c.days + 1, Math.ceil(n / (c.perDay * c.share))); tone = 'bad'; text = `The new version is worse, but only ${pct(back, 0)} of canaries catch it. To catch it 8 times in 10 you need about ${num(n)} canary answers. That is about ${d} days at this share and traffic.`; }
    else if (small) { tone = 'info'; text = `The new version is a little worse, by an amount you said you accept. ${pct(back, 0)} of canaries roll it back and ${pct(go, 0)} let it continue. Both can be reasonable.`; }
    else if (back > .05) { tone = 'msg'; text = `The new version is not worse, yet ${pct(back, 0)} of canaries raise an alarm. ${c.peek ? 'Every extra look is another chance for bad luck to look like a problem.' : 'With so few answers, one or two unlucky ones are enough.'}`; }
    else if (go >= .8) { tone = 'ok'; text = `The new version is not worse, and ${pct(go, 0)} of canaries show that any harm is below your limit.`; }
    else { tone = 'msg'; text = `The new version is fine, but ${pct(wait, 0)} of canaries end with "not enough answers to know". No alarm is not the same as proof.`; }
    out.replaceChildren(
      h('div', { class: 'cols', style: STATS }, ui.stat(c.peek ? 'answers from the new version (average)' : 'answers from the new version', num(nn)), ui.stat('extra bad answers during the canary', num(Math.max(0, gap) * nn)), ui.stat('extra bad answers if you had released to all', num(Math.max(0, gap) * c.perDay * c.days))),
      ui.verdict(tone, text),
      h('p', GAP, h('b', {}, 'What 600 canaries with these settings decide')),
      ui.bar('Roll back', back, pct(back, 0), 'bad'), ui.bar('Continue', go, pct(go, 0)), ui.bar('Cannot tell yet', wait, pct(wait, 0), 'mute'),
      h('p', GAP, h('b', {}, 'Twenty of them, one line each')),
      plot(all.slice(0, 20), c.accept),
      h('p', {}, 'A line is the 95% range for the change in bad answers. Thick and right of "no change" means roll back. Thick and left of the dashed limit means continue. A thin line cannot tell.'));
  }
  root.append(h('div', { class: 'cols' }, h('div', {}, now.el, old.el, acc.el), h('div', {}, share.el, vol.el, days.el)),
    h('div', { class: 'row' }, peek.el, ui.button('Draw 600 new canaries', () => { seed += 101; draw(); }, true)), out,
    h('p', {}, h('small', {}, 'Simplified: every answer is graded and the grade is always right, answers are independent, and people behave the same on every day.')));
  draw();
});

/* ---------- incident drill: every view is computed from the same simulated messages ---------- */
const START = 35, END = 60, RATE = 40;           // minute 0 = 13:10, trouble 13:45, page 14:10
const clock = m => { const t = 13 * 60 + 10 + m; return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
const logn = (r, med, sd) => med * Math.exp(sd * gauss(r));
function simulate(cause, seed, rng) {
  const r = rng(seed), out = [];
  for (let m = 0; m < END; m++) for (let i = 0; i < RATE; i++) {
    const on = m >= START, q = { m, spans: [], events: [], rules: false, degraded: false, timeouts: 0, rejects: 0 };
    const add = (name, ms, bad) => { q.spans.push([name, ms, bad]); };
    const slowDb = on && cause === 'db';
    q.db = logn(r, slowDb ? 2900 : 20, slowDb ? .45 : .4); add('load readings (database)', q.db, slowDb && q.db > 500);
    if (slowDb && q.db > 1000) q.events.push({ level: 'WARNING', event: 'slow_query', table: 'readings', ms: Math.round(q.db), waiting_for: 'lock' });
    q.degraded = on && cause === 'guard' && r() < 1 / 3;
    if (q.degraded) q.events.push({ level: 'WARNING', event: 'guard_unavailable', guard: 'emergency_check', replica: 'c', error: 'no route to host' });
    add(q.degraded ? 'check input (emergency check failed)' : 'check input', logn(r, q.degraded ? 25 : 180, .3), q.degraded);
    let done = false;
    for (let t = 0; t < 2 && !done; t++) {
      if (r() < (on && cause === 'provider' ? .6 : .01)) { q.timeouts++; q.models = [...(q.models || []), 3000]; add('model A (timeout)', 3000, true); q.events.push({ level: 'WARNING', event: 'model_timeout', provider: 'A', after_ms: 3000 }); const b = logn(r, 1700, .25); q.models.push(b); add('model B', b); }
      else { const a = logn(r, 1700, .25); q.models = [...(q.models || []), a]; add('model A', a); }
      const rej = r() < (on && cause === 'prompt' ? .6 : .04);
      add(rej ? 'check answer (rejected)' : 'check answer', logn(r, 30, .2), rej);
      if (rej) { q.rejects++; q.events.push({ level: 'WARNING', event: 'draft_rejected', rule: 'engineer_line_missing', prompt: m >= 28 ? 'v14' : 'v13', attempt: t + 1 }); } else done = true;
    }
    q.rules = !done; q.ms = q.spans.reduce((a, x) => a + x[1], 0); q.http500 = r() < .002; out.push(q);
  }
  return out;
}
const p95 = a => { const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(b.length * .95))]; };
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const METRICS = {
  total: ['Whole answer, 95th percentile', 's', q => p95(q.map(x => x.ms)) / 1000, 'Slow, but this number cannot say which step is slow.'],
  http: ['HTTP errors', '%', q => mean(q.map(x => +x.http500)) * 100, 'Flat. AI products often fail with status 200.'],
  db: ['Database step, 95th percentile', 's', q => p95(q.map(x => x.db)) / 1000],
  model: ['One model call, 95th percentile', 's', q => p95(q.flatMap(x => x.models)) / 1000],
  timeouts: ['Messages with a model timeout', '%', q => mean(q.map(x => +(x.timeouts > 0))) * 100],
  reject: ['Answers with a rejected draft', '%', q => mean(q.map(x => +(x.rejects > 0))) * 100],
  rules: ['Rules answer instead of model answer', '%', q => mean(q.map(x => +x.rules)) * 100],
  guard: ['Messages without the emergency check', '%', q => mean(q.map(x => +x.degraded)) * 100],
};
const CASES = [
  ['A', 'prompt', 'PAGE 14:10. Heating chat is slow: 95th percentile above the 4 second target.'],
  ['B', 'db', 'PAGE 14:10. Heating chat is slow: 95th percentile above the 4 second target.'],
  ['C', 'guard', 'TICKET 14:10. Support writes: "A customer told the assistant about a smell of gas and got an ordinary answer." No alert has fired.'],
  ['D', 'provider', 'PAGE 14:10. Heating chat is slow: 95th percentile above the 4 second target.']];
const CHANGES = [['13:38', 'Release r42 finished: prompt v13 became v14'], ['13:41', 'New replica "c" added on a new host'], ['13:44', 'Migration started: new column on table readings'], ['14:05', 'Provider A status page: "All systems operational"']];
const FIX = {
  prompt: ['Go back to prompt v13', 'draft_rejected', 'Prompt v14 lost the engineer line. The answer check rejected most drafts, so many people waited for two model calls, and about a third got the plain rules answer. The model itself was as fast as before. The check protected people, and its rejection count was the clue.', 'the share of answers with a rejected draft did not rise'],
  db: ['Cancel the migration', 'slow_query', 'The migration asked for its lock again and again, waited several seconds each time, and every read of the readings table queued behind it. One step, the database, explains all the extra time. A short lock_timeout and a limit on retries would have turned this into one failed deploy step.', 'the database step was as fast as before'],
  guard: ['Take replica c out of traffic', 'guard_unavailable', 'The emergency check runs as a separate service, and the firewall on the new host blocked it. So about a third of messages went on without the check. Speed and HTTP errors looked normal. A readiness check that calls the service would have kept replica c away from people, and a count above zero should page you.', 'every message still had the emergency check'],
  provider: ['Send traffic to provider B', 'model_timeout', 'Provider A stopped answering for more than half of the calls. People waited 3 seconds before the backup started. None of your changes caused it, and its status page still said that all was well. Trust your own numbers first.', 'timeouts to provider A stayed near their usual 1%'],
};
Course.lab('operate-incident', (root, ui) => {
  const { h } = ui; let data, cause, used, tries, solved, looks;
  const page = h('div'), board = h('div'), stats = h('div', { class: 'cols', style: { ...STATS, margin: '1rem 0' } }), end = h('div'), tools = h('div'), acts = h('div');
  const slices = () => Array.from({ length: 12 }, (_, i) => data.filter(q => q.m >= i * 5 && q.m < i * 5 + 5));
  function chart(key) {
    const [name, unit, fn] = METRICS[key], v = slices().map(fn), top = Math.max(...v, unit === '%' ? 5 : .1) * 1.15, W = 340, X = i => 44 + i * 26, Y = x => 112 - x / top * 92;
    const f = x => x.toFixed(unit === '%' ? (x >= 10 ? 0 : 1) : (x >= 1 ? 1 : 2)) + (unit === '%' ? '%' : ' s');
    const g = s('svg', { viewBox: `0 0 ${W} 140`, role: 'img', 'aria-label': `${name}. ${v.map((x, i) => clock(i * 5) + ' ' + f(x)).join(', ')}` });
    g.style.cssText = 'display:block;width:100%;max-width:440px';
    g.append(s('line', { x1: 44, x2: 332, y1: 112, y2: 112, class: 'd-line' }), s('text', { x: 40, y: 116, class: 'd-small', 'text-anchor': 'end' }, '0'), s('text', { x: 40, y: 26, class: 'd-small', 'text-anchor': 'end' }, f(top / 1.15)));
    g.append(s('path', { d: v.map((x, i) => (i ? 'L' : 'M') + X(i) + ' ' + Y(x)).join(''), fill: 'none', stroke: 'var(--info)', 'stroke-width': 3 }));
    v.forEach((x, i) => g.append(s('circle', { cx: X(i), cy: Y(x), r: 3.5, fill: 'var(--info)' })));
    [0, 3, 7, 11].forEach(i => g.append(s('text', { x: X(i), y: 132, class: 'd-small', 'text-anchor': i === 11 ? 'end' : 'middle' }, clock(i * 5))));
    const a = mean(v.slice(0, 7)), b = mean(v.slice(7));
    return [`Metric: ${name}`, g, `Average before 13:45: ${f(a)}. After: ${f(b)}.`];
  }
  function trace() {
    const pool = data.filter(q => q.m >= 50).sort((a, b) => a.ms - b.ms), q = pool[Math.floor(pool.length * .9)], W = 340;
    const g = s('svg', { viewBox: `0 0 ${W} ${q.spans.length * 36 + 8}`, role: 'img', 'aria-label': 'Trace: ' + q.spans.map(x => `${x[0]} ${Math.round(x[1])} ms`).join(', ') });
    g.style.cssText = 'display:block;width:100%;max-width:440px'; let t = 0;
    q.spans.forEach(([n, ms, bad], i) => { const y = i * 36; g.append(s('text', { x: 4, y: y + 14, class: 'd-small' }, `${n}  ${num(ms)} ms`), s('rect', { x: 4 + t / q.ms * 330, y: y + 19, width: Math.max(3, ms / q.ms * 330), height: 11, fill: bad ? 'var(--bad)' : 'var(--info)' })); t += ms; });
    return [`Trace: one slow message at ${clock(q.m)}, ${(q.ms / 1000).toFixed(1)} s in total`, g, 'One message only. It shows where the time went, not how many people have the same problem.'];
  }
  function logs() {
    const w = data.filter(q => q.m >= 50).flatMap(q => q.events), before = data.filter(q => q.m >= 20 && q.m < 30).flatMap(q => q.events);
    return ['Logs: last 6 warnings', h('ul', { class: 'log' }, w.slice(-6).map(x => h('li', {}, h('code', {}, JSON.stringify(x))))), `Warnings from 14:00 to 14:10: ${w.length}. In a normal 10 minutes (13:30 to 13:40): ${before.length}.`];
  }
  const changes = () => ['Recent changes', h('ul', { class: 'log' }, CHANGES.map(([t, x]) => h('li', {}, h('b', {}, t + ' '), x))), 'Three changes just before the trouble. Time alone cannot tell you which one matters, or whether any does.'];
  function look(id, cost, make, free) {
    if (solved || looks.has(id)) return; looks.add(id); used += cost;
    const [title, node, note] = make();
    [...board.children].forEach(d => { d.open = false; });
    board.prepend(h('details', { open: true }, h('summary', {}, title), node, h('p', {}, note))); if (!free) paint();
  }
  function paint() {
    stats.replaceChildren(ui.stat('minutes since the alert', used), ui.stat('messages sent in that time', num(used * RATE)), ui.stat('wrong actions', tries));
  }
  function act(k) {
    if (solved) return;
    if (k !== cause) { tries++; used += 10; paint(); end.replaceChildren(ui.verdict('bad', h('b', {}, `"${FIX[k][0]}" changed nothing. 10 minutes lost. `), `The evidence was against it: ${FIX[k][3]}. Look for the one number that did move.`)); return; }
    solved = true; used += 3; paint();
    const own = data.filter(q => q.m >= START), hurt = own.filter(q => q.ms > 4000 || q.rules || q.degraded).length / own.length;
    end.replaceChildren(ui.verdict('ok', h('b', {}, 'That stops it. '), FIX[k][2]), h('p', GAP, `Trouble lasted from 13:45 to ${clock(60 + used)}. About ${pct(hurt, 0)} of messages were slow, got the plain rules answer, or missed a safety check. That is roughly ${num(hurt * RATE * (25 + used))} messages. ${looks.size <= 3 ? 'You needed very few looks.' : 'Try the next incident with fewer looks: first the metric that splits the suspects, then one trace or log to confirm.'}`));
  }
  function start(i) {
    const c = CASES[i]; cause = c[1]; data = simulate(cause, 11 + i * 17, ui.rng); used = 0; tries = 0; solved = false; looks = new Set();
    page.replaceChildren(ui.verdict('msg', h('b', {}, c[2]))); board.replaceChildren(); end.replaceChildren();
    look('total', 0, () => chart('total'), true); paint();
  }
  const pick = ui.choice('Incident', CASES.map((c, i) => [i, 'Incident ' + c[0]]), 0, start);
  const sel = h('select', { 'aria-label': 'Metric' }, Object.entries(METRICS).filter(([k]) => k !== 'total').map(([k, m]) => h('option', { value: k }, m[0])));
  tools.append(h('p', {}, h('b', {}, 'Look at evidence'), ' (each look takes time, newest on top)'),
    h('div', { class: 'row' }, sel, ui.button('Show metric, 1 min', () => look('m-' + sel.value, 1, () => chart(sel.value)))),
    h('div', { class: 'row' }, ui.button('Open a slow trace, 2 min', () => look('trace', 2, trace)), ui.button('Read warnings, 3 min', () => look('logs', 3, logs)), ui.button('List changes, 1 min', () => look('changes', 1, changes))));
  acts.append(h('p', {}, h('b', {}, 'Act'), ' (a wrong action costs 10 min)'), h('div', { class: 'row' }, Object.entries(FIX).map(([k, f]) => ui.button(f[0], () => act(k), true))));
  root.append(pick.el, page, stats, tools, board, acts, end,
    h('p', GAP, h('small', {}, 'Invented incidents. 2,400 simulated messages feed every chart, trace and log line, so the views always agree with each other. Real incidents can have two causes at once.')));
  start(0);
});
})();
