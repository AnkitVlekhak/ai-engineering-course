/* Lab 1: three ways to deliver the same answer, on one clock. Everything is computed from the sliders. */
Course.lab('streaming-race', (root, ui) => {
  const { h } = ui;
  const GOOD = [
    'Your boiler pressure is 0.6 bar now.',
    'That is below the range printed in your manual.',
    'The same gauge showed 1.4 bar in March.',
    'A heating engineer can explain what this means for you.',
    'Show them this message at the visit.',
  ];
  const BAD = { sentence: 'Remove the gas valve cover yourself today.', whole: 'So your pressure has gone up since March.' };
  const FALLBACK = 'Your boiler pressure is 0.6 bar, which is below the range printed in your manual. A heating engineer can explain what this means for you.';
  const secs = ms => (ms / 1000).toFixed(1) + ' s';

  let sim, run = 0;
  const ttft = ui.slider({ label: 'Wait before first word', min: 200, max: 3000, step: 100, value: 600, format: v => secs(v), onInput: recompute });
  const tps = ui.slider({ label: 'Model speed', min: 5, max: 80, step: 5, value: 15, format: v => v + ' words per second', onInput: recompute });
  const chk = ui.slider({ label: 'Time for one safety check', min: 0, max: 1000, step: 50, value: 150, format: v => v + ' ms', onInput: recompute });
  const where = ui.choice('Bad sentence position', [['0', 'No bad sentence'], ['2', 'Sentence 2 is bad'], ['4', 'Sentence 4 is bad']], '2', recompute);
  const kind = ui.choice('Kind of problem', [['sentence', 'Unsafe on its own'], ['whole', 'Wrong only in context']], 'sentence', recompute);
  const clock = ui.slider({ label: 'Clock', min: 0, max: 100, step: 1, value: 100, format: () => '', onInput: () => { run++; draw(); } });
  const clockOut = clock.el.querySelector('output');

  /* Build the timeline from the inputs. One token = one word (real tokens are a little smaller). */
  function build() {
    const k = +where.value, mode = kind.value, C = chk.value;
    const sentences = GOOD.map((s, i) => (i + 1 === k ? BAD[mode] : s));
    const words = []; const ends = [];
    sentences.forEach((s, si) => { s.split(' ').forEach(w => words.push({ w, si })); ends.push(words.length - 1); });
    const at = i => ttft.value + (i / tps.value) * 1000;
    words.forEach((x, i) => { x.t = at(i); });
    const tEnd = at(words.length - 1);
    const sentenceCheckSees = k && mode === 'sentence';
    /* one-shot: wait for everything, check once, show once */
    const one = { first: tEnd + C, done: tEnd + C, badFrom: null, badTo: null };
    /* raw: every word is shown when it arrives; one check at the end can replace the text */
    const raw = { first: at(0), done: tEnd + C, badFrom: k ? words.find(x => x.si === k - 1).t : null, badTo: k ? tEnd + C : null };
    /* checked: a sentence is shown after its check; checks queue up; a failed check stops the stream and all later sentence checks.
       Like the chapter's server, the last sentence has no check of its own: it goes out with the final event. */
    const shown = []; let free = 0, held = false;
    ends.slice(0, -1).forEach((e, si) => {
      if (held) return;
      const start = Math.max(at(e), free), end = start + C; free = end;
      if (sentenceCheckSees && si === k - 1) { held = true; shown.push({ si, t: end, held: true }); return; }
      shown.push({ si, t: end });
    });
    const finalAt = Math.max(tEnd, free) + C;
    const visible = shown.filter(x => !x.held);
    const badShown = k && !sentenceCheckSees ? shown.find(x => x.si === k - 1) : null;
    const chkd = { first: visible.length ? visible[0].t : finalAt, done: finalAt, badFrom: badShown ? badShown.t : null, badTo: badShown ? finalAt : null, heldAt: held ? shown.find(x => x.held).t : null };
    return { k, mode, sentences, words, shown, one, raw, chkd, total: 1.08 * Math.max(one.done, raw.done, chkd.done) }; /* a little time after the end, so the finished answer is visible on every bar */
  }

  const lanes = [
    { key: 'one', name: 'One-shot', sub: 'wait, check, then show' },
    { key: 'raw', name: 'Raw tokens', sub: 'show every word at once' },
    { key: 'chkd', name: 'Checked sentences', sub: 'show a sentence after its check' },
  ].map(l => {
    l.screen = h('div', { class: 'screen', style: { minHeight: '9.5rem' } });
    l.state = h('span', { class: 'pill' });
    l.fill = h('i', { style: { position: 'absolute', left: '0', top: '0', bottom: '0', background: 'var(--ok)', borderRadius: '3px' } });
    l.bad = h('i', { style: { position: 'absolute', top: '0', bottom: '0', background: 'var(--bad)', borderRadius: '3px' } });
    l.head = h('i', { style: { position: 'absolute', top: '-3px', bottom: '-3px', width: '3px', background: 'var(--ink)' } });
    l.track = h('div', { style: { position: 'relative', height: '1rem', background: 'var(--panel)', borderRadius: '3px', margin: '.3rem 0 .4rem' }, 'aria-hidden': 'true' }, l.fill, l.bad, l.head);
    l.nums = h('p', { style: { margin: '0 0 .6rem', fontSize: '.95rem' } });
    l.el = h('div', {}, h('p', { style: { margin: '0 0 .4rem' } }, h('b', {}, l.name), h('br'), h('span', { style: { color: 'var(--soft)', fontSize: '.95rem' } }, l.sub)), l.track, l.nums, l.screen);
    return l;
  });
  const end = h('div');
  const badSpan = t => h('strong', { class: 'is-bad', style: { padding: '0 .2em', borderRadius: '3px' } }, t);
  const sentenceNodes = (list, k) => list.flatMap((s, i) => [s.si + 1 === k ? badSpan(s.text) : s.text, ' ']);

  function draw() {
    const t = (clock.value / 100) * sim.total, k = sim.k;
    clockOut.textContent = secs(t) + ' of ' + secs(sim.total);
    for (const l of lanes) {
      const d = sim[l.key];
      let kids = [], state = 'Blank screen', tone = '';
      if (l.key === 'one') {
        if (t >= d.done) { kids = [k ? FALLBACK : sim.sentences.join(' ')]; state = k ? 'Safe answer shown' : 'Answer shown'; tone = 'is-ok'; }
      } else if (l.key === 'raw') {
        if (t >= d.done && k) { kids = [FALLBACK]; state = 'Replaced, too late'; tone = 'is-msg'; }
        else {
          const got = sim.words.filter(x => x.t <= t);
          const by = sim.sentences.map((_, si) => ({ si, text: got.filter(x => x.si === si).map(x => x.w).join(' ') })).filter(x => x.text);
          kids = sentenceNodes(by, k);
          if (got.length) { state = t >= d.done ? 'Answer shown' : 'Writing'; tone = t >= d.done ? 'is-ok' : 'is-info'; }
          if (d.badFrom != null && t >= d.badFrom) { state = 'Bad text on screen'; tone = 'is-bad'; }
        }
      } else {
        if (t >= d.done) { kids = [k ? FALLBACK : sim.sentences.join(' ')]; state = k ? (d.badFrom != null ? 'Replaced, too late' : 'Safe answer shown') : 'Answer confirmed'; tone = k && d.badFrom != null ? 'is-msg' : 'is-ok'; }
        else {
          const vis = sim.shown.filter(x => !x.held && x.t <= t).map(x => ({ si: x.si, text: sim.sentences[x.si] }));
          kids = sentenceNodes(vis, k); state = 'Status: writing'; tone = 'is-info';
          if (d.heldAt != null && t >= d.heldAt) { state = 'Status: checking (sentence held back)'; tone = 'is-msg'; }
          if (d.badFrom != null && t >= d.badFrom) { state = 'Bad text on screen'; tone = 'is-bad'; }
        }
      }
      l.state.className = 'pill ' + tone; l.state.textContent = state;
      l.screen.replaceChildren(h('p', { style: { margin: '0 0 .5rem' } }, l.state), h('p', { style: { margin: '0' } }, kids));
      const pct = x => (100 * x / sim.total) + '%';
      l.fill.style.left = pct(d.first); l.fill.style.width = pct(sim.total - d.first);
      l.bad.style.display = d.badFrom == null ? 'none' : '';
      if (d.badFrom != null) { l.bad.style.left = pct(d.badFrom); l.bad.style.width = pct(d.badTo - d.badFrom); }
      l.head.style.left = 'calc(' + pct(t) + ' - 1px)';
    }
  }

  function recompute() {
    run++; sim = build();
    /* open on the most telling moment: bad text visible in the raw lane, or the first checked sentence */
    const tell = sim.raw.badFrom != null ? (sim.raw.badFrom + sim.raw.badTo) / 2 : sim.chkd.first;
    clock.set(Math.round(100 * tell / sim.total));
    for (const l of lanes) {
      const d = sim[l.key];
      l.nums.replaceChildren('First text: ', h('b', {}, secs(d.first)), '. Finished: ', h('b', {}, secs(d.done)), '. Bad text seen: ',
        h('b', {}, d.badFrom == null ? 'no' : 'yes, for ' + secs(d.badTo - d.badFrom)), '.');
    }
    const { one, raw, chkd, k, mode } = sim;
    let v;
    if (!k) v = ['info', `Nothing went wrong this time. ${chkd.done - one.done > 50 ? `Sentence checks queued up behind each other, so that lane finished ${secs(chkd.done - one.done)} later than the others.` : 'All three finish at the same time.'} Streaming did not make the answer faster. It moved the first text from ${secs(one.first)} to ${secs(raw.first)} (raw) or ${secs(chkd.first)} (checked). Now add a bad sentence.`];
    else if (mode === 'sentence' && chkd.first < one.first * 0.8) v = ['ok', `Raw tokens showed the unsafe sentence for ${secs(raw.badTo - raw.badFrom)} before the final check replaced it. Replacing text does not make a person unread it. Checked sentences never showed it, and still put text on screen at ${secs(chkd.first)} instead of ${secs(one.first)}. This works because one sentence was enough for the check to see the problem.`];
    else if (mode === 'sentence') v = ['msg', `Checked sentences kept the unsafe sentence off the screen, but first text came at ${secs(chkd.first)} against ${secs(one.first)} for one-shot. With a fast model, a slow check, or a bad first sentence, sentence streaming buys little. A status event plus one-shot is simpler.`];
    else v = ['bad', `Each sentence looked fine alone, so the sentence check passed it. Only the final check, which reads the whole answer, saw that it contradicts the other numbers. Both streaming lanes showed wrong text (raw for ${secs(raw.badTo - raw.badFrom)}, checked for ${secs(chkd.badTo - chkd.badFrom)}). When a rule needs the whole answer, wait for the whole answer.`];
    end.replaceChildren(ui.verdict(v[0], v[1]));
    draw();
  }

  function play() {
    const id = ++run; const real = ui.reduced() ? 0 : Math.min(sim.total, 9000); const t0 = performance.now();
    if (!real) { clock.set(100); draw(); return; }
    clock.set(0); draw();
    const step = now => {
      if (id !== run) return;
      const f = Math.min(1, (now - t0) / real); clock.set(Math.round(f * 100)); draw();
      if (f < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  root.append(
    h('div', { class: 'cols' }, h('div', {}, ttft.el, tps.el, chk.el), h('div', {}, h('p', { style: { margin: '0 0 .3rem' } }, h('b', {}, 'Inject a bad sentence')), where.el, h('p', { style: { margin: '0 0 .3rem' } }, h('b', {}, 'What kind?')), kind.el)),
    h('div', { class: 'row' }, ui.button('Run the race', play, true), h('div', { style: { flex: '1 1 12rem' } }, clock.el)),
    h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,13.5rem),1fr))', gap: '1.1rem' } }, lanes.map(l => l.el)),
    h('p', { style: { color: 'var(--soft)', fontSize: '.95rem', margin: '1rem 0 0' } }, 'The clock starts at a telling moment. Drag it, or run the race, to see any other. Bars: the coloured part is when text is on screen. The bar turns to the warning colour while bad text is visible; the label above each text says the same in words. Simplified: one token is one word, the model writes at a steady speed, every check takes the same time and they run one after another, the raw lane gets one check at the end, and the checker always catches what it is able to see. The example text is invented.'),
    end);
  recompute();
});

/* Lab 2: cut a real SSE byte stream into chunks and parse it two ways. Uses the browser's own TextEncoder and TextDecoder. */
Course.lab('streaming-chunks', (root, ui) => {
  const { h } = ui;
  const WIRE = 'event: sentence\ndata: {"text": "तापमान 37 °C है।"}\n\n: ping\n\nevent: done\ndata: {"reason": "stop"}\n\n';
  const bytes = new TextEncoder().encode(WIRE);
  const EXPECT = 2;
  const out = h('div');
  const size = ui.slider({ label: 'Chunk size', min: 1, max: bytes.length, step: 1, value: 24, format: v => v + (v === 1 ? ' byte' : ' bytes'), onInput: draw });

  function naive(chunks) { /* wrong on purpose: treats every chunk as complete text holding complete lines */
    const res = [];
    for (const c of chunks) for (const line of new TextDecoder().decode(c).split('\n')) {
      if (!line.startsWith('data: ')) continue;
      try { res.push({ ok: true, v: JSON.parse(line.slice(6)) }); } catch { res.push({ ok: false, v: line }); }
    }
    return res;
  }
  function buffered(chunks) {
    const res = [], dec = new TextDecoder(); let buf = '';
    for (const c of chunks) {
      buf += dec.decode(c, { stream: true });
      let cut;
      while ((cut = buf.indexOf('\n\n')) !== -1) {
        const block = buf.slice(0, cut); buf = buf.slice(cut + 2);
        const data = block.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trimStart()).join('\n');
        if (data) res.push({ ok: true, v: JSON.parse(data) });
      }
    }
    return res;
  }
  const show = r => r.length ? r.map(x => h('li', { class: x.ok && !JSON.stringify(x.v).includes('\uFFFD') ? '' : 'is-bad' }, x.ok ? JSON.stringify(x.v) : 'JSON error on: ' + x.v)) : [h('li', { class: 'is-bad' }, 'No events at all.')];

  function draw() {
    const n = size.value, chunks = [];
    for (let i = 0; i < bytes.length; i += n) chunks.push(bytes.subarray(i, i + n));
    const a = naive(chunks), b = buffered(chunks);
    const good = a.filter(x => x.ok && !JSON.stringify(x.v).includes('\uFFFD')).length;
    const broken = chunks.filter(c => new TextDecoder().decode(c).includes('\uFFFD')).length;
    const pills = chunks.slice(0, 60).map(c => h('span', { class: 'pill' + (new TextDecoder().decode(c).includes('\uFFFD') ? ' is-bad' : ''), style: { margin: '0 .3rem .3rem 0', fontFamily: 'Mono,monospace', fontWeight: '400', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } }, new TextDecoder().decode(c).replace(/\n/g, '\u21B5')));
    out.replaceChildren(
      h('p', { style: { margin: '0 0 .4rem' } }, h('b', {}, `The network delivers ${chunks.length} chunk${chunks.length === 1 ? '' : 's'}`), ' (\u21B5 is a line break, \uFFFD is a character cut in half)'),
      h('div', { style: { maxHeight: '9rem', overflow: 'auto', margin: '0 0 1rem' }, tabindex: '0', role: 'group', 'aria-label': 'Chunks as delivered' }, pills, chunks.length > 60 ? ` and ${chunks.length - 60} more` : null),
      h('div', { class: 'cols' },
        h('div', {}, h('p', { style: { margin: '0 0 .3rem' } }, h('b', {}, 'Parser A: handle each chunk alone')), h('ul', { class: 'log' }, show(a))),
        h('div', {}, h('p', { style: { margin: '0 0 .3rem' } }, h('b', {}, 'Parser B: buffer until a blank line')), h('ul', { class: 'log' }, show(b)))),
      h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: '.8rem' } }, ui.stat('events the server sent', String(EXPECT)), ui.stat('correct events from parser A', String(good)), ui.stat('correct events from parser B', String(b.length)), ui.stat('chunks with a cut character', String(broken))),
      ui.verdict(good === EXPECT ? 'msg' : 'bad', good === EXPECT
        ? `At ${n} bytes every data line happens to land whole inside one chunk, so parser A works. This is what you usually see on your own laptop, and why the bug reaches production. Move the slider a little either way: it is luck, not size, that makes it work.`
        : `Parser A recovered ${good} of ${EXPECT} events. ${a.some(x => !x.ok) ? 'A chunk ended in the middle of a JSON line, so parsing failed. ' : 'A cut fell inside a “data: ” label, so that line was not recognised and vanished without any error. '}${broken ? 'A chunk also ended inside a multi-byte character. ' : ''}Parser B gives the same ${b.length} events at every chunk size, because it keeps unfinished bytes and unfinished events for the next chunk.`));
  }
  root.append(size.el, out);
  draw();
});
