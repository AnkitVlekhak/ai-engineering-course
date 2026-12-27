/* Lab 1: one request, two providers, one budget. Pure arithmetic on the control values. */
Course.lab('reliability-budget', (root, ui) => {
  const { h } = ui;
  const S = v => (Math.round(v * 10) / 10).toFixed(1) + ' s';
  const MAX = 12, REFUSE = 0.1, THRESHOLD = 4;
  let mode = 'hang';

  /* A timeout shorter than the time left fires inside the chain and is recorded.
     A timeout as long as the time left never fires: the budget cancels the call first. */
  function simulate(c) {
    const natA = c.mode === 'hang' ? Infinity : c.mode === 'refuse' ? REFUSE : c.a;
    const limA = c.share ? Math.min(c.per, c.budget / 2) : c.per;
    const endA = Math.min(natA, limA, c.budget);
    if (c.mode === 'slow' && natA <= limA && natA < c.budget) return { who: 'A', wait: natA, A: [endA, 'ok', 'answers'], B: null, learns: null };
    const learns = c.mode === 'refuse' || limA < c.budget;
    const A = [endA, 'bad', c.mode === 'refuse' ? 'refuses the connection' : learns ? 'cut off by its own timeout' : 'cancelled by the budget'];
    if (endA >= c.budget) return { who: 'R', wait: c.budget, A, B: null, learns };
    const left = c.budget - endA, limB = Math.min(c.per, left), okB = c.b <= limB && endA + c.b < c.budget;
    const endB = okB ? endA + c.b : endA + limB;
    return { who: okB ? 'B' : 'R', wait: endB, A, B: [endA, endB, okB ? 'ok' : 'bad', okB ? 'answers' : c.per < left ? 'cut off by its own timeout' : 'cancelled by the budget'], learns };
  }

  const track = (label, from, to, tone, text, scale) => h('div', { style: { margin: '0 0 .8rem' } },
    h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '0 .7rem' } }, h('b', {}, label), h('span', {}, text)),
    h('div', { style: { position: 'relative', height: '1.5rem', background: 'var(--panel)', borderRadius: '4px', overflow: 'hidden' } },
      to > from ? h('div', { style: { position: 'absolute', top: 0, bottom: 0, left: from / scale * 100 + '%', width: (to - from) / scale * 100 + '%', background: `var(--${tone})` } }) : null));

  const view = h('div'), strip = h('div'), stats = h('div', { class: 'cols', style: { gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,13rem),1fr))' } }), end = h('div');
  const budget = ui.slider({ label: 'Total budget for the reply', min: 2, max: MAX, step: 0.5, value: 8, format: S, onInput: draw });
  const per = ui.slider({ label: 'Timeout for each provider', min: 0.5, max: MAX, step: 0.5, value: 10, format: S, onInput: draw });
  const aLat = ui.slider({ label: 'Provider A needs', min: 0.5, max: 10, step: 0.5, value: 2.5, format: S, onInput: draw });
  const bLat = ui.slider({ label: 'Provider B needs', min: 0.5, max: 8, step: 0.5, value: 1.5, format: S, onInput: draw });
  const how = ui.choice('What provider A does', [['hang', 'A hangs'], ['slow', 'A works, but takes time'], ['refuse', 'A refuses at once']], mode, v => { mode = v; draw(); });
  const share = ui.toggle('Deadline aware: A may use at most half of the budget', false, draw);
  const preset = (label, b, p) => ui.button(label, () => { budget.set(b); per.set(p); share.set(false); draw(); });

  function draw() {
    const c = { budget: budget.value, per: per.value, a: aLat.value, b: bLat.value, mode, share: share.checked };
    const r = simulate(c), scale = c.budget;
    aLat.el.hidden = mode !== 'slow';
    view.replaceChildren(
      track('Provider A', 0, r.A[0], r.A[1], `${r.A[2]} at ${S(r.A[0])}`, scale),
      r.B ? track('Provider B', r.B[0], r.B[1], r.B[2], `starts at ${S(r.B[0])}, ${r.B[3]} at ${S(r.B[1])}`, scale)
        : track('Provider B', 0, 0, 'ok', r.who === 'A' ? 'not needed' : 'never called: no time left', scale),
      h('div', { style: { display: 'flex', justifyContent: 'space-between', color: 'var(--soft)' } }, h('span', {}, 'request starts'), h('span', {}, 'budget ends at ' + S(c.budget))));

    const cells = [], good = { A: [], B: [], R: [] };
    for (let p = 0.5; p <= MAX; p += 0.5) {
      const w = simulate({ ...c, per: p }).who; good[w].push(p);
      cells.push(h('span', { style: { flex: '1 1 0', textAlign: 'center', fontSize: '.8rem', fontWeight: 700, lineHeight: '1.7rem', background: `var(--${w === 'R' ? 'bad' : 'ok'}-bg)`, outline: p === c.per ? '3px solid var(--ink)' : 'none', outlineOffset: '-1px', position: 'relative', zIndex: p === c.per ? 1 : 0 } }, w));
    }
    const span = a => {                       /* neighbouring settings joined into ranges */
      const runs = []; a.forEach(p => { const r = runs[runs.length - 1]; if (r && p - r[1] <= 0.5) r[1] = p; else runs.push([p, p]); });
      return runs.map(([x, y]) => x === y ? S(x) : `${S(x)} to ${S(y)}`).join(' and ') || 'no setting';
    };
    strip.replaceChildren(h('p', { style: { margin: '1rem 0 .3rem' } }, h('b', {}, 'Who answers for every possible timeout, 0.5 s to 12 s')),
      h('div', { style: { display: 'flex', gap: '1px' }, 'aria-hidden': 'true' }, cells),
      h('p', { style: { color: 'var(--soft)', margin: '.4rem 0 1rem' } }, `A answers: ${span(good.A)}. B answers: ${span(good.B)}. R (rules answer only): ${span(good.R)}. The outlined cell is your setting.`));

    const next = r.learns === null ? 'stays closed' : r.learns ? 'opens' : 'never opens';
    stats.replaceChildren(ui.stat('the user waits', S(r.wait)), ui.stat('who answers', { A: 'Provider A', B: 'Provider B', R: 'Rules' }[r.who]), ui.stat(`A's breaker after ${THRESHOLD} such requests`, next));

    let tone, msg;
    if (r.who === 'A') [tone, msg] = ['ok', `A is slow but healthy, and the timeout is long enough to let it finish. Now lower the timeout below ${S(c.a)}: you would throw away a good answer.`];
    else if (r.who === 'B' && mode === 'refuse') [tone, msg] = ['ok', `A quick refusal leaves time for the backup, even with a badly chosen timeout. This is why a test that only raises errors does not find this mistake. Switch back to a hang.`];
    else if (r.who === 'B') {
      const wasted = mode === 'slow';
      [tone, msg] = wasted ? ['msg', `B saved the reply, but A was healthy and needed only ${S(c.a)}. The timeout is cutting off normal answers, so you pay for two calls. Measure real latency before choosing it.`]
        : ['ok', `The backup really runs. The user waits ${S(r.wait)}. After ${THRESHOLD} failures the breaker skips A, and the wait drops to about ${S(c.b)}.`];
    } else if (!r.B) [tone, msg] = ['bad', `B is healthy and nobody asked it. A was allowed to use all ${S(c.budget)}. The budget also cancels the call before A's timeout can fire, so no failure is recorded, the breaker never opens, and the next user waits ${S(c.budget)} too.`];
    else if (c.b >= c.budget - r.A[0]) [tone, msg] = ['bad', `B started with ${S(c.budget - r.A[0])} left, but it needs ${S(c.b)} and must finish before the budget ends. Give A less time, or give the whole reply more.`];
    else if (mode === 'slow') [tone, msg] = ['bad', `Both providers are healthy, and a ${S(c.per)} timeout cut both of them off. A needs ${S(c.a)} and B needs ${S(c.b)}. A limit below normal latency creates its own outage.`];
    else [tone, msg] = ['bad', `B had ${S(c.budget - r.A[0])} left but its own timeout is ${S(c.per)}, and it needs ${S(c.b)}. A timeout below normal latency turns a healthy backup into a failure.`];
    end.replaceChildren(ui.verdict(tone, msg));
  }

  root.append(h('div', { class: 'row' }, preset('Reply 8 s, each call 10 s', 8, 10), preset('Reply 8 s, each call 3 s', 8, 3)),
    how.el, h('div', { class: 'cols' }, h('div', {}, budget.el, per.el), h('div', {}, aLat.el, bLat.el, share.el)),
    view, strip, stats, end,
    h('p', { style: { color: 'var(--soft)', margin: '1rem 0 0' } }, 'Simplified: two providers, fixed response times, and a timeout that covers the whole call. The breaker opens after 4 failures in a row.'));
  draw();
});

/* Lab 2: the same traffic through three breaker designs. A small discrete-event simulation. */
Course.lab('reliability-breaker', (root, ui) => {
  const { h } = ui;
  const KEYS = 3, T_OK = 0.8, T_401 = 0.2, T_HANG = 3;
  const S = v => (Math.round(v * 10) / 10).toFixed(1) + ' s';
  let fault = 'key', designs = [], now = 0, lastN = 10, sentFixed = false;

  class Breaker {
    constructor(name, log) { Object.assign(this, { name, log, state: 'closed', fails: 0, openedAt: 0, trial: false }); }
    refresh(t) { if (this.state === 'open' && t - this.openedAt >= cool.value - 1e-9) { this.state = 'half-open'; this.trial = false; } }
    allow(t) {
      this.refresh(t);
      if (this.state === 'closed') return true;
      if (this.state === 'open' || this.trial) return false;
      this.trial = true; this.log(t, `${this.name}: one trial call allowed`); return true;
    }
    ok(t) { if (this.state !== 'closed') this.log(t, `${this.name}: success, breaker closes`); this.state = 'closed'; this.fails = 0; this.trial = false; }
    fail(t) {
      this.refresh(t); const wasTrial = this.state === 'half-open';
      this.fails++;
      if (wasTrial || (this.state === 'closed' && this.fails >= limit.value)) {
        this.log(t, wasTrial ? `${this.name}: trial failed, open again` : `${this.name}: failure ${this.fails}, breaker opens`);
        this.state = 'open'; this.openedAt = t; this.trial = false;
      }
    }
    release() { this.trial = false; }
  }

  function make(id, title, about) {
    const events = [], log = (t, m) => events.push(`${S(t)}  ${m}`);
    const list = id === 'shared' ? [new Breaker('Shared', log)] : [1, 2, 3].map(k => new Breaker('Key ' + k, log));
    if (id === 'domain') list.unshift(new Breaker('Provider', log));
    /* the breakers one call depends on */
    const guards = k => id === 'shared' ? [list[0]] : id === 'key' ? [list[k]] : [list[0], list[k + 1]];
    return { id, title, about, events, list, last: null,
      allow(k, t) { const g = guards(k); for (let i = 0; i < g.length; i++) if (!g[i].allow(t)) { g.slice(0, i).forEach(b => b.release()); return false; } return true; },
      report(k, kind, t) {
        const g = guards(k);
        if (kind === 'ok') g.forEach(b => b.ok(t));
        else if (id !== 'domain') g[0].fail(t);
        else if (kind === '401') { g[0].ok(t); g[1].fail(t); }     /* it replied, so the provider is up */
        else { g[0].fail(t); g[1].release(); }                     /* silence says nothing about the key */
      } };
  }

  const outcome = k => fixed.checked || fault === 'none' ? 'ok' : fault === 'down' ? 'hang' : k === 0 ? '401' : 'ok';
  const cost = { ok: T_OK, 401: T_401, hang: T_HANG };

  function wave(d, n) {
    const q = []; let seq = 0, calls = 0; const res = [];
    const advance = (u, k, t) => {
      while (k < KEYS && !d.allow(k, t)) k++;
      if (k >= KEYS) { res.push({ by: 'rules', wait: t - now }); return; }
      calls++; const kind = outcome(k); q.push({ t: t + cost[kind], seq: seq++, u, k, kind });
    };
    d.events.length = 0;
    for (let u = 0; u < n; u++) advance(u, 0, now);
    while (q.length) {
      q.sort((a, b) => a.t - b.t || a.seq - b.seq); const e = q.shift();
      d.report(e.k, e.kind, e.t);
      if (e.kind === 'ok') res.push({ by: 'model', wait: e.t - now }); else advance(e.u, e.k + 1, e.t);
    }
    const model = res.filter(r => r.by === 'model').length;
    d.last = { n, model, rules: n - model, failed: calls - model, worst: Math.max(...res.map(r => r.wait)) };
  }

  const cols = h('div', { class: 'cols', style: { gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,14rem),1fr))' } }), end = h('div'), clock = h('p', { style: { margin: '0 0 .8rem' } });
  const limit = ui.slider({ label: 'Failures in a row that open a breaker', min: 1, max: 12, value: 4, onInput: () => restart() });
  const cool = ui.slider({ label: 'Cooldown before a trial', min: 5, max: 60, step: 5, value: 20, format: v => v + ' s', onInput: () => restart() });
  const fixed = ui.toggle('The fault is repaired now', false, () => draw());
  const situation = ui.choice('What is broken', [['key', 'Key 1 is revoked'], ['down', 'The provider hangs'], ['none', 'Nothing']], fault, v => { fault = v; restart(); });

  function send(n) { lastN = n; sentFixed = fixed.checked; designs.forEach(d => wave(d, n)); now += Math.max(...designs.map(d => d.last.worst)); draw(); }
  function restart() {
    now = 0; fixed.set(false);
    designs = [make('shared', 'One shared breaker', 'The simplest design: one for all three keys.'), make('key', 'One breaker per key', 'Each key is judged alone.'), make('domain', 'Split by cause', 'A rejected key counts against the key. A timeout counts against the provider.')];
    send(10);
  }

  function draw() {
    clock.replaceChildren(h('b', {}, `Clock: ${S(now)}. `), `Last traffic: ${lastN} ${lastN === 1 ? 'user' : 'users at the same moment'}.`);
    cols.replaceChildren(...designs.map(d => {
      d.list.forEach(b => b.refresh(now)); const l = d.last;
      return h('div', {}, h('h4', { style: { margin: '0 0 .2rem' } }, d.title), h('p', { style: { color: 'var(--soft)', margin: '0 0 .6rem' } }, d.about),
        h('div', {}, h('b', {}, `${l.model} model, ${l.rules} rules`), ' answers'),
        h('div', { 'aria-hidden': 'true', style: { display: 'flex', height: '1.2rem', borderRadius: '4px', overflow: 'hidden', margin: '.2rem 0 .5rem' } },
          h('i', { style: { flex: `${l.model} 0 0`, background: 'var(--ok)' } }), h('i', { style: { flex: `${l.rules} 0 0`, background: 'var(--msg)' } })),
        h('div', {}, `Failed calls: ${l.failed}`), h('div', { style: { margin: '0 0 .6rem' } }, `Longest wait: ${S(l.worst)}`),
        h('ul', { class: 'log' }, d.list.map(b => h('li', {}, h('b', {}, b.name + ' '), h('span', { class: 'pill ' + { closed: 'is-ok', open: 'is-bad', 'half-open': 'is-msg' }[b.state] }, b.state),
          b.state === 'open' ? ` ${Math.ceil(b.openedAt + cool.value - now)} s left` : b.state === 'half-open' ? ' next call is a trial' : ` ${b.fails} ${b.fails === 1 ? 'failure' : 'failures'}`))),
        h('details', {}, h('summary', {}, `What happened (${d.events.length})`), d.events.length ? h('ul', {}, d.events.map(e => h('li', {}, e))) : h('p', {}, 'No breaker changed state.')));
    }));
    const [s, k, x] = designs.map(d => d.last); let tone, msg;
    if (fixed.checked || fault === 'none') {
      const closed = b => b.state === 'closed', stuck = designs.some(d => d.last.rules);
      if (fixed.checked && !sentFixed) [tone, msg] = ['msg', designs.every(d => d.list.every(closed)) ? 'The fault is repaired and every breaker is closed. Send traffic to confirm it.'
        : 'The fault is repaired, but an open breaker does not know that yet. Wait for the cooldown, then send traffic and watch the trial. This delay is the price of a breaker.'];
      else if (stuck && designs.every(d => d.list.some(closed))) [tone, msg] = ['msg', 'A trial call worked and its breaker closed. Users who arrived while the trial was running still got the rules answer. Send traffic again to see everyone served.'];
      else [tone, msg] = stuck ? ['msg', 'Nothing is broken now, but an open breaker is still refusing calls. Wait for the cooldown, then send traffic: one trial call closes it.'] : ['ok', 'Healthy traffic looks the same in all three designs. The difference only shows on a bad day, so you must test for the bad day.'];
    } else if (fault === 'key') {
      [tone, msg] = s.rules > k.rules ? ['bad', `Two of the three keys are healthy, yet with a shared breaker ${s.rules} of ${s.n} ${s.n === 1 ? 'user' : 'users'} lost the model. The failures of key 1 closed the door on keys 2 and 3. Judged separately, only key 1 is skipped.${designs[0].list[0].state === 'closed' ? ' The shared breaker shows closed again because calls already on their way to key 2 succeeded, so the next crowd meets the same trouble.' : ''}`]
        : s.failed ? ['msg', `Everyone got an answer this time. In the shared design each success also resets the failure count, so the dead key can stay hidden: it is tried first, and fails, again and again. Send 1 user several times and compare the counts.`]
          : ['ok', 'No call was wasted: the bad key is being skipped.'];
    } else if (designs.every(d => d.list.some(b => b.state === 'half-open'))) {
      [tone, msg] = ['msg', 'The cooldown is over. Send traffic now and each half-open breaker lets one call through as a trial. Repair the fault first, or leave it broken, and compare what the trial does.'];
    } else {
      [tone, msg] = k.failed > s.failed ? ['bad', `Now separate breakers look worse. All keys lead to the same dead server, but each key must learn it alone: ${k.failed} calls hung and the longest wait was ${S(k.worst)}, against ${s.failed} ${s.failed === 1 ? 'call' : 'calls'} and ${S(s.worst)} with one shared breaker. Splitting by cause gets both days right.`]
        : ['ok', `The breakers have learned. The longest wait is now ${S(Math.max(s.worst, k.worst, x.worst))}, and the rules answer comes at once. Wait for the cooldown and watch the trial.`];
    }
    end.replaceChildren(ui.verdict(tone, msg));
  }

  root.append(situation.el, h('div', { class: 'cols' }, limit.el, cool.el),
    h('div', { class: 'row' }, ui.button('10 users at once', () => send(10), true), ui.button('1 user', () => send(1)), ui.button('Wait 10 s', () => { now += 10; draw(); }), ui.button('Start again', restart)),
    h('div', { class: 'row' }, fixed.el), clock, cols, end,
    h('p', { style: { color: 'var(--soft)', margin: '1rem 0 0' } }, 'Simplified: one provider with three keys, no total budget, and fixed times (answer 0.8 s, rejected key 0.2 s, timeout 3 s). The breaker follows the same rules as the code in this chapter.'));
  restart();
});
