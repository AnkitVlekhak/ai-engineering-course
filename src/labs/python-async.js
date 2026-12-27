/* Lab 1: one event loop, N requests, a health check. A small discrete-event simulation. */
Course.lab('python-async-loop', (root, ui) => {
  const { h } = ui;
  const NS = 'http://www.w3.org/2000/svg';
  const s = (tag, attrs, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v); e.append(...kids); return e; };
  const PING_EVERY = 0.5, PING_COST = 0.001, PING_TIMEOUT = 2;
  const sec = v => (v >= 10 ? v.toFixed(0) : v >= 1 ? v.toFixed(1) : v.toFixed(2)) + ' s';
  const ms = v => Math.round(v * 1000) + ' ms';
  const short = v => v < 1 ? ms(v) : sec(v);
  let mode = 'block', run = 0;

  /* The loop takes the task that became ready first, runs it until it awaits or returns, then takes the next. */
  function simulate(n, w, c, mode, pool) {
    const half = c / 2, todo = [], loop = [], reqs = [], pings = [], threads = Array(pool).fill(0);
    let seq = 0, t = 0;
    const push = (ready, pre, block, post, req, fn) => todo.push({ ready, pre, block, post, req, fn, seq: seq++ });
    for (let i = 0; i < n; i++) {
      const r = { segs: [], done: 0 }; reqs.push(r);
      const second = ready => push(ready, half, 0, 0, r, en => { r.done = en; });
      /* A blocking handler has no await, so it keeps the loop from its first line to its last. */
      if (mode === 'block') push(0, half, w, half, r, en => { r.done = en; });
      else push(0, half, 0, 0, r, en => {
        if (mode === 'async') { r.segs.push(['parked', en, en + w]); second(en + w); }
        else {
          let k = 0; threads.forEach((f, j) => { if (f < threads[k]) k = j; });
          const start = Math.max(en, threads[k]); threads[k] = start + w;
          if (start > en) r.segs.push(['queued', en, start]);
          r.segs.push(['thread', start, start + w]); second(start + w);
        }
      });
    }
    const horizon = n * (w + c) + w + 2;
    for (let k = 0; 0.25 + k * PING_EVERY < horizon; k++) { const p = { at: 0.25 + k * PING_EVERY, end: 0 }; pings.push(p); push(p.at, PING_COST, 0, 0, null, en => { p.end = en; }); }
    while (todo.length) {
      let b = 0; for (let i = 1; i < todo.length; i++) if (todo[i].ready < todo[b].ready || (todo[i].ready === todo[b].ready && todo[i].seq < todo[b].seq)) b = i;
      const it = todo.splice(b, 1)[0], st = Math.max(t, it.ready), a = st + it.pre, b2 = a + it.block, en = b2 + it.post;
      if (it.req) {
        if (st > it.ready + 1e-9) it.req.segs.push(['late', it.ready, st]);
      }
      for (const part of [['run', st, a], ['blocked', a, b2], ['run', b2, en]]) if (part[2] > part[1]) { loop.push(part); if (it.req) it.req.segs.push(part); }
      t = en; it.fn(en);
    }
    const end = Math.max(...reqs.map(r => r.done));
    const seen = pings.filter(p => p.at <= end).map(p => ({ at: p.at, end: p.end, delay: Math.max(0, p.end - p.at - PING_COST) }));
    const sum = k => loop.filter(x => x[0] === k && x[1] < end).reduce((a, x) => a + Math.min(x[2], end) - x[1], 0);
    return { reqs, loop, pings: seen, end, busy: sum('run'), blocked: sum('blocked'), worst: Math.max(0, ...seen.map(p => p.delay)), failed: seen.filter(p => p.delay > PING_TIMEOUT).length };
  }

  const look = {
    run: ['var(--ink)', 14, 'Python is running on the loop'],
    blocked: ['var(--bad)', 14, 'Blocking call: the loop is stuck here'],
    parked: ['var(--ok)', 4, 'Parked at await: the loop is free'],
    thread: ['var(--info)', 8, 'Waiting inside a worker thread'],
    queued: ['var(--msg)', 4, 'No free thread yet'],
    late: ['var(--bad)', 2, 'Ready, but the loop is busy'],
  };
  const seg = (kind, x1, x2, y) => {
    const [fill, ht] = look[kind], wd = Math.max(1.5, x2 - x1);
    const el = s('rect', { x: x1.toFixed(1), y: y - ht / 2, width: wd.toFixed(1), height: ht, style: `fill:${fill}` });
    if (kind === 'late') el.setAttribute('style', `fill:none;stroke:${fill};stroke-width:2;stroke-dasharray:3 3`), el.setAttribute('height', 1), el.setAttribute('y', y);
    if (kind === 'queued') el.setAttribute('style', `fill:none;stroke:${fill};stroke-width:3;stroke-dasharray:6 3`), el.setAttribute('height', 1), el.setAttribute('y', y);
    return el;
  };

  const L = 118, W = 578, ROW = 24;
  let scaleEnd = 1, cursor = null;
  const X = t => L + Math.min(t, scaleEnd) / scaleEnd * W;
  function draw(r) {
    const n = r.reqs.length, top = 30, H = top + (n + 2) * ROW + 34;
    scaleEnd = Math.max(1, r.end * 1.03);
    const step = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20].find(v => scaleEnd / v <= 8) || 20;
    const g = s('svg', { viewBox: `0 0 710 ${H}`, role: 'img', 'aria-label': `Timeline of ${n} requests and a health check on one event loop. All requests finish after ${sec(r.end)}. The slowest health check answer took ${short(r.worst)}.` });
    for (let v = 0; v <= scaleEnd + 1e-9; v += step) {
      g.append(s('line', { x1: X(v), x2: X(v), y1: top - 8, y2: H - 30, style: 'stroke:var(--rule);stroke-width:1' }), s('text', { x: X(v), y: H - 12, class: 'd-small d-mid' }, (step < 1 ? v.toFixed(1) : v.toFixed(0)) + ' s'));
    }
    const label = (txt, y, bold) => g.append(s('text', { x: 4, y: y + 5, class: bold ? 'd-title' : 'd-small' }, txt));
    let y = top + 4;
    label('Event loop', y, true); r.loop.forEach(([k, a, b]) => { if (a <= r.end) g.append(seg(k, X(a), X(b), y)); });
    y += ROW; label('Health check', y, true);
    r.pings.forEach(p => {
      const x = X(p.at);
      if (p.delay < 0.1) g.append(s('circle', { cx: x, cy: y, r: 4, style: 'fill:var(--ok)' }));
      else if (p.delay <= PING_TIMEOUT) g.append(s('circle', { cx: x, cy: y, r: 4.5, style: 'fill:var(--page);stroke:var(--msg);stroke-width:2.5' }));
      else g.append(s('path', { d: `M${x - 4.5} ${y - 4.5}l9 9m0 -9l-9 9`, style: 'stroke:var(--bad);stroke-width:3;fill:none' }));
    });
    r.reqs.forEach((q, i) => { y += ROW; label('Request ' + (i + 1), y); q.segs.forEach(([k, a, b]) => g.append(seg(k, X(a), X(b), y))); });
    cursor = s('line', { x1: L, x2: L, y1: top - 10, y2: H - 30, style: 'stroke:var(--msg);stroke-width:3;display:none' }); g.append(cursor);
    return g;
  }

  function explain(r, n, w, c, mode, pool) {
    const health = !r.pings.length ? 'This run was too short for a health check to arrive.' : r.failed ? `${r.failed} health check${r.failed > 1 ? 's' : ''} waited more than ${PING_TIMEOUT} s, so ${r.failed > 1 ? 'each one counts' : 'it counts'} as a failure.` : r.worst > 0.1 ? `The slowest health check took ${short(r.worst)}. That is under the ${PING_TIMEOUT} s limit, but any user who arrived then waited just as long.` : 'Every health check was answered at once.';
    if (mode === 'block') return [r.failed ? 'bad' : 'msg', `The loop was stuck inside blocking calls for ${sec(r.blocked)}${n > 1 ? ', one request after another' : ''}, so ${n > 1 ? n + ' requests' : 'the request'} took ${sec(r.end)}. ${health}${n > 1 ? ' The waits add up: nothing overlaps.' : r.worst > 0.1 ? ' One slow call is enough.' : ''}`];
    const cpuNote = r.worst > 0.1 ? ` Nothing blocks on the network, but Python work also holds the loop: ${ms(c)} for each of ${n} requests. ${health}` : ' ' + health;
    if (mode === 'async') return r.end <= (w + c) * 1.5
      ? [r.worst > 0.1 ? 'msg' : 'ok', `${n > 1 ? `All ${n} requests waited at the same time, so the whole batch` : 'The request'} took ${sec(r.end)}, close to one single wait of ${sec(w)}. The loop itself worked for only ${short(r.busy)}.${cpuNote}`]
      : ['msg', `The waits overlapped, but the batch still took ${sec(r.end)}. The Python work cannot overlap: ${n} requests times ${ms(c)} is ${short(n * c)} on one thread.${cpuNote}`];
    const waves = Math.ceil(n / pool);
    return [r.worst > 0.1 || waves > 1 ? 'msg' : 'ok', `The blocking calls did not hold the loop, because they ran in ${pool} worker thread${pool > 1 ? 's' : ''}. ${waves > 1 ? `Only ${pool} can wait at once, so the waits went through in ${waves} groups and the last one finished after ${sec(r.end)}. With an async client it would be ${sec(simulate(n, w, c, 'async', pool).end)}.` : `There was a thread for every request, so the batch took ${sec(r.end)}.`}${cpuNote}`];
  }

  const out = h('div'), stats = h('div', { class: 'cols' }), end = h('div'), status = h('p', { role: 'status', 'aria-live': 'polite' }, '');
  const frame = h('div', { tabindex: '0', role: 'group', 'aria-label': 'Timeline. Scroll sideways on a small screen.', style: { overflowX: 'auto', margin: '0 0 1rem' } }, out);
  let last = null;
  function update() {
    run++; status.textContent = '';
    const n = nS.value, w = wS.value, c = cS.value / 1000, pool = pS.value;
    last = simulate(n, w, c, mode, pool);
    const g = draw(last); g.style.minWidth = '620px'; g.style.display = 'block'; g.style.width = '100%'; g.style.height = 'auto';
    out.replaceChildren(g);
    stats.replaceChildren(ui.stat('until the last request is done', sec(last.end)), ui.stat('slowest health check answer', short(last.worst)), ui.stat(`health checks over ${PING_TIMEOUT} s, of ${last.pings.length}`, String(last.failed)));
    const [tone, text] = explain(last, n, w, c, mode, pool);
    end.replaceChildren(ui.verdict(tone, text));
    poolNote.textContent = mode === 'thread' ? '' : 'The thread pool is only used in the third mode.';
  }
  async function play() {
    update(); const id = run, r = last; cursor.style.display = '';
    for (let i = 0; i <= 60; i++) {
      const t = r.end * i / 60, x = X(t);
      cursor.setAttribute('x1', x); cursor.setAttribute('x2', x);
      const cur = r.loop.find(z => z[1] <= t && t < z[2]), waiting = r.pings.filter(p => p.at <= t && t < p.end && p.delay >= 0.1).length;
      const parked = r.reqs.filter(q => q.segs.some(z => (z[0] === 'parked' || z[0] === 'thread' || z[0] === 'queued') && z[1] <= t && t < z[2])).length;
      status.textContent = `At ${sec(t)}: the loop is ${cur ? (cur[0] === 'blocked' ? 'stuck in a blocking call' : 'running Python') : 'idle and ready'}. ${parked} request${parked === 1 ? ' is' : 's are'} waiting off the loop. ${waiting} health check${waiting === 1 ? ' is' : 's are'} unanswered.`;
      await ui.sleep(70); if (id !== run) return;
    }
    cursor.style.display = 'none'; status.textContent = 'Replay finished.';
  }

  const nS = ui.slider({ label: 'Requests arriving together', min: 1, max: 12, value: 6, onInput: update });
  const wS = ui.slider({ label: 'Each waits for a database or model', min: 0.1, max: 6, step: 0.1, value: 1, format: v => v.toFixed(1) + ' s', onInput: update });
  const cS = ui.slider({ label: 'Python work per request (CPU)', min: 0, max: 200, step: 10, value: 10, format: v => v + ' ms', onInput: update });
  const pS = ui.slider({ label: 'Threads in the pool', min: 1, max: 8, value: 4, onInput: update });
  const poolNote = h('small', {}, '');
  const modes = [['block', 'Call it directly (blocks)'], ['async', 'await an async client'], ['thread', 'Send it to a thread pool']];
  const modeBtns = modes.map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(v === mode), onclick: () => setMode(v) }, l));
  function setMode(v) { mode = v; modeBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(modes[i][0] === v))); update(); }
  const preset = (label, n, w, c, m, p) => ui.button(label, () => { nS.set(n); wS.set(w); cS.set(c); pS.set(p); setMode(m); });
  const legend = h('div', { class: 'row', style: { fontSize: '.92rem', gap: '.3rem 1.1rem' } }, Object.entries(look).map(([k, v]) => {
    const g = s('svg', { viewBox: '0 0 30 16', width: 30, height: 16, 'aria-hidden': 'true' }, seg(k, 2, 28, 8));
    return h('span', { style: { display: 'inline-flex', gap: '.4rem', alignItems: 'center' } }, g, v[2]);
  }), h('span', {}, `Health check, drawn where it arrives: filled dot = answered at once, ring = made to wait, cross = waited over ${PING_TIMEOUT} s`));

  root.append(
    h('p', {}, h('b', {}, 'How does the handler wait?')), h('div', { class: 'row', role: 'group', 'aria-label': 'How the handler waits' }, modeBtns),
    h('div', { class: 'cols' }, h('div', {}, nS.el, wS.el), h('div', {}, cS.el, pS.el, poolNote)),
    h('p', {}, h('b', {}, 'Situations to try')),
    h('div', { class: 'row' }, preset('One stuck query', 1, 6, 10, 'block', 4), preset('Ten quick queries, blocking', 10, 0.5, 10, 'block', 4), preset('Same ten, awaited', 10, 0.5, 10, 'async', 4), preset('Same ten, 4 threads', 10, 0.5, 10, 'thread', 4), preset('Heavy CPU, awaited', 10, 0.5, 200, 'async', 4)),
    frame, legend, stats, end,
    h('div', { class: 'row', style: { marginTop: '1rem' } }, ui.button('Replay in slow motion', play, true)), status,
    h('p', {}, h('small', {}, `Simplified: all requests arrive at time 0, every wait has the same length, a health check arrives every ${PING_EVERY * 1000} ms and needs 1 ms of loop time, and threads cost nothing to start. A real loop also has network buffers and many more small tasks. The ${PING_TIMEOUT} s limit is the one in the companion app's Dockerfile, but that check runs every 30 s, and by default Docker needs three failures in a row before it marks the container unhealthy.`)));
  update();
});

/* Lab 2: a semaphore in front of a provider that accepts only so many calls at once. */
Course.lab('python-async-limit', (root, ui) => {
  const { h } = ui;
  function simulate(n, limit, cap) {
    let pending = n, running = 0, ok = 0, refused = 0, t = 0, peak = 0; const finish = [];
    for (;;) {
      while (pending > 0 && running < limit) {            /* a free slot in your semaphore */
        pending--;
        if (running < cap) { running++; finish.push(t + 1); peak = Math.max(peak, running); }
        else refused++;                                    /* provider is full: 429 at once, slot is free again */
      }
      if (!finish.length) break;
      t = finish.shift(); running--; ok++;
    }
    return { ok, refused, t, peak };
  }
  const out = h('div');
  function update() {
    const n = nS.value, cap = aS.value, limit = none.checked ? n : lS.value, r = simulate(n, limit, cap);
    const best = Math.ceil(n / cap);
    out.replaceChildren(
      ui.bar('Answered', r.ok / n, `${r.ok}`, ''), ui.bar('Refused (429)', r.refused / n, `${r.refused}`, 'bad'),
      h('div', { class: 'cols', style: { marginTop: '1rem' } }, ui.stat('time for the whole batch', r.t + ' s'), ui.stat('most calls in flight at once', String(r.peak)), ui.stat('one at a time would take', n + ' s')),
      r.refused
        ? ui.verdict('bad', `${none.checked ? 'With no limit, all ' + n + ' calls started together.' : 'Your limit of ' + limit + ' is above what the provider accepts.'} The first ${cap} got in. The other ${r.refused} started while the provider was full and were refused at once. The batch "finished" in ${r.t} s, but most of the work is missing.`)
        : n <= cap && limit >= n
          ? ui.verdict('info', `All ${n} calls fit inside the provider's ${cap} places, so nothing was refused. Make more calls than the provider accepts to see why the limit matters.`)
        : limit < cap
          ? ui.verdict('info', `All ${n} calls succeeded in ${r.t} s. You used ${limit} of the provider's ${cap} places. ${best < r.t ? `Raising the limit to ${cap} would bring it down to ${best} s, with no refusals.` : 'A higher limit would not finish this batch any sooner.'}`)
          : ui.verdict('ok', `All ${n} calls succeeded in ${r.t} s, the fastest this provider allows. The limit sits exactly at what the provider accepts. In real life, stay a little below it: other parts of your app use the same key.`));
  }
  const nS = ui.slider({ label: 'Calls to make', min: 10, max: 200, step: 10, value: 60, onInput: update });
  const lS = ui.slider({ label: 'Your limit: asyncio.Semaphore(...)', min: 1, max: 40, value: 5, onInput: update });
  const aS = ui.slider({ label: 'Provider accepts at once', min: 5, max: 30, value: 10, onInput: update });
  const none = ui.toggle('No limit at all (plain gather)', false, update);
  root.append(h('div', { class: 'cols' }, h('div', {}, nS.el, lS.el), h('div', {}, aS.el, none.el)), out,
    h('p', { style: { marginTop: '1rem' } }, h('small', {}, 'Simplified: every call takes exactly 1 second, the provider refuses extra calls immediately, and nothing is retried. Real providers also count requests and tokens per minute.')));
  update();
});
