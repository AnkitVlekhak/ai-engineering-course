Course.lab('multimodal-extract', (root, ui) => {
  const { h } = ui;
  // Invented garage inspection sheet. paper = what is really printed. read = the text layer or OCR text. got = what the extractor returned.
  const R = (test, paper, unit, lo, hi, o = {}) => ({ test, paper, unit, lo, hi, min: o.min ?? 0, max: o.max ?? 1e6, read: o.read ?? paper,
    got: o.got === undefined ? { v: o.read ?? paper, u: unit, flag: flagOf(+(o.read ?? paper), lo, hi), conf: o.conf ?? 0.95 } : o.got });
  function flagOf(v, lo, hi) { return v < lo ? 'low' : v > hi ? 'high' : 'normal'; }
  const g = (v, u, flag, conf) => ({ v, u, flag, conf });
  const ROWS = [
    R('Tyre pressure', '1.6', 'bar', 2.2, 2.6, { max: 6, got: g('1.6', 'bar', 'normal', 0.97) }),
    R('Fuel pressure', '3.5', 'bar', 3, 4, { max: 10, got: g('3.5', 'psi', 'normal', 0.93) }),
    R('Battery charge', '12', '%', 40, 100, { max: 100, got: g('72', '%', 'normal', 0.91) }),
    R('Tread depth', '4.1', 'mm', 1.6, 8, { max: 50, got: g('41', 'mm', 'normal', 0.88) }),
    R('Oil temperature', '95', '°C', 60, 110, { max: 200, got: g('950', '°C', 'high', 0.96) }),
    R('Idle speed', '750', 'rpm', 650, 850, { max: 3000, got: g('850', 'rpm', 'normal', 0.94) }),
    R('Alternator', '13.7', 'V', 13.5, 14.8, { max: 30, read: '13.1', conf: 0.98 }),
    R('Brake pads', '7.2', 'mm', 3, 12, { max: 25, got: null }),
    R('Water in brake fluid', '1.4', '%', 0, 3, { max: 100, conf: 0.62 }),
    R('Oil level', '82', '%', 50, 100, { max: 100, conf: 0.99 }),
  ];
  const on = { flag: false, unit: false, plaus: false, line: false, count: false };
  const names = { flag: 'Recompute the flag from value and range', unit: 'Accept only the expected unit', plaus: 'Reject implausible numbers', line: 'Value and unit must be on the quoted line', count: 'Count the reading lines on the page' };
  const table = h('div', { class: 'tablewrap', tabindex: '0', role: 'region', 'aria-label': 'Result for each row' });
  const stats = h('div', { class: 'cols' });
  const end = h('div', { 'aria-live': 'polite' });
  function reasons(r, conf) {
    const x = r.got, why = [], v = +x.v;
    if (on.flag && x.flag !== flagOf(v, r.lo, r.hi)) why.push('flag disagrees');
    if (on.unit && x.u !== r.unit) why.push('unit');
    if (on.plaus && (v < r.min || v > r.max)) why.push('implausible');
    if (on.line) { const line = [r.read, r.unit, String(r.lo), String(r.hi)]; if (!line.includes(x.v) || !line.includes(x.u)) why.push('not on line'); }
    if (x.conf < conf) why.push('low confidence');
    return why;
  }
  function draw() {
    const conf = slider.value, mode = human.value;
    const slipped = [];
    let silent = 0, seen = 0, wrongTotal = 0, held = 0;
    const body = ROWS.map(r => {
      const x = r.got;
      const wrong = !x || x.v !== r.paper || x.u !== r.unit || x.flag !== flagOf(+r.paper, r.lo, r.hi);
      if (wrong) wrongTotal++;
      let why = [], tone = '', result;
      if (!x) {
        if (on.count) {
          why = ['row count'];
          if (mode === 'none') { held++; result = 'Held: sheet is incomplete'; tone = 'is-msg'; } else { seen++; result = 'Person adds the row'; tone = 'is-ok'; }
        } else { silent++; slipped.push(r.test); result = 'LOST, nobody knows'; tone = 'is-bad'; }
      } else {
        why = reasons(r, conf);
        const looks = mode === 'all' || (mode === 'flagged' && why.length);
        if (looks) seen++;
        if (looks) { result = wrong ? 'Person fixes it' : 'Person confirms it'; tone = wrong ? 'is-ok' : ''; }
        else if (why.length) { held++; result = 'Held back, not stored'; tone = 'is-msg'; }
        else if (wrong) { silent++; slipped.push(r.test); result = 'WRONG and stored'; tone = 'is-bad'; }
        else result = 'Right, stored';
      }
      const shown = x ? `${x.v} ${x.u}, ${x.flag}` : '(no row)';
      return h('tr', { class: tone }, h('td', {}, h('b', {}, r.test), h('br'), result), h('td', {}, `${r.paper} ${r.unit}`), h('td', {}, shown, x ? h('small', {}, ` (confidence ${x.conf.toFixed(2)})`) : ''), h('td', {}, why.join(', ') || 'none'));
    });
    table.replaceChildren(h('table', {}, h('thead', {}, h('tr', {}, ['Item and outcome', 'On the paper', 'Extractor says', 'Rules that fired'].map(t => h('th', {}, t)))), h('tbody', {}, body)));
    stats.replaceChildren(ui.stat('Errors that slip through', `${silent} of ${wrongTotal}`), ui.stat('Rows held back', String(held)), ui.stat('Person checks', `${seen} rows, about ${seen * 8} s`));
    const why = { Alternator: 'Alternator: the OCR text itself says 13.1, so every rule agrees with it.', 'Idle speed': 'Idle speed: the range limit was taken as the value, and it is on the line.' };
    end.replaceChildren(silent
      ? ui.verdict('bad', `${silent} wrong or missing result${silent > 1 ? 's' : ''} would reach the user as fact. ` + (mode === 'all' && !on.count ? 'The person checked every row shown, but a lost row is not shown.' : Object.values(on).every(Boolean) && mode !== 'all' ? `Every rule is on. What is left needs eyes on the original. ${slipped.map(t => why[t] || '').join(' ')}` : 'Switch on another rule, or change who looks.'))
      : held ? ui.verdict('msg', 'Nothing wrong was stored, but some rows are stuck. Someone has to resolve them.')
      : mode === 'all' ? ui.verdict('ok', 'Everything wrong was fixed. This assumes a careful person who compares each row with the original. Tired people click Confirm.')
      : ui.verdict('ok', 'Nothing wrong was stored.'));
  }
  const slider = ui.slider({ label: 'Flag rows with confidence below', min: 0, max: 1, step: 0.01, value: 0, format: v => v ? v.toFixed(2) : 'off', onInput: () => draw() });
  const human = ui.choice('Who looks at the original?', [['none', 'Nobody'], ['flagged', 'A person, flagged rows'], ['all', 'A person, every row']], 'none', () => draw());
  root.append(h('div', { class: 'cols' }, h('div', {}, Object.keys(on).map(k => ui.toggle(names[k], false, v => { on[k] = v; draw(); }).el)), h('div', {}, slider.el, h('p', {}, h('b', {}, 'Who looks at the original?')), human.el)), stats, end, table,
    h('p', {}, h('small', {}, 'Simplified: the inspection sheet, the errors and the confidence numbers are invented, a person who looks is always right, and each row is assumed to take 8 seconds. The rules are real checks run on these values.')));
  draw();
});

Course.lab('multimodal-latency', (root, ui) => {
  const { h } = ui;
  // Invented pauses (ms) that people make in the middle of a sentence.
  const PAUSES = [150, 200, 220, 250, 300, 320, 350, 400, 420, 450, 500, 550, 600, 650, 700, 800, 900, 1000, 1200, 1600];
  const out = h('div', { 'aria-live': 'polite' });
  let stream = true, tool = false, filler = false;
  const ms = v => `${v} ms`;
  const sl = (label, min, max, step, value, format = ms) => ui.slider({ label, min, max, step, value, format, onInput: () => draw() });
  const arch = ui.choice('Design', [['chain', 'Chain: STT, model, TTS'], ['s2s', 'Speech to speech']], 'chain', () => draw());
  const wait = sl('Silence before the turn ends', 150, 2000, 50, 700);
  const net = sl('Network, each way', 20, 300, 10, 80);
  const stt = sl('STT finishes (chain only)', 50, 800, 10, 250);
  const llm = sl('Model starts replying', 200, 2000, 50, 650);
  const tts = sl('TTS first audio (chain only)', 80, 800, 10, 150);
  const len = sl('Reply length', 20, 200, 10, 80, v => `${v} tokens`);
  function draw() {
    const chain = arch.value === 'chain', n = len.value, first = Math.min(15, n);
    const stages = [['Network in', net.value], ['End of turn wait', wait.value]];
    if (chain) stages.push(['Speech to text', stt.value]);
    stages.push(['Model starts', llm.value]);
    if (chain) {
      stages.push([stream ? 'First sentence written' : 'Whole reply written', (stream ? first : n) * 20]);
      stages.push([stream ? 'First audio made' : 'Whole audio made', tts.value + (stream ? 0 : n * 10)]);
    } else if (!stream) stages.push(['Whole reply made', n * 20]);
    stages.push(['Network out and playback', net.value + 40]);
    const base = stages.reduce((a, s) => a + s[1], 0);
    const answer = base + (tool ? 1200 : 0), 
      // The filler is one short sentence, so it never waits for the whole reply.
      quick = net.value * 2 + 40 + wait.value + llm.value + (chain ? stt.value + first * 20 + tts.value : 0),
      sound = tool && filler ? quick : answer;
    if (tool) stages.splice(stages.length - 1, 0, [filler ? 'Tool call (after filler)' : 'Tool call, in silence', 1200]);
    const max = Math.max(...stages.map(s => s[1]));
    const biggest = stages.filter(s => !(filler && s[0].startsWith('Tool'))).reduce((a, s) => s[1] > a[1] ? s : a);
    const cut = PAUSES.filter(p => p > wait.value).length;
    const tone = v => v <= 1500 ? 'ok' : v <= 2200 ? 'msg' : 'bad';
    out.replaceChildren(
      h('div', {}, stages.map(([t, v]) => ui.bar(t, v / max, `${v} ms`, t === biggest[0] ? 'msg' : 'info'))),
      h('div', { class: 'cols' }, ui.stat('First sound', `${(sound / 1000).toFixed(2)} s`), ui.stat('Answer starts', `${(answer / 1000).toFixed(2)} s`), ui.stat('Pauses that get cut off', `${cut} of ${PAUSES.length}`)),
      ui.verdict(tone(sound) === 'ok' && cut > 6 ? 'msg' : tone(sound),
        (sound <= 1500 ? 'First sound is within a 1.5 s budget. ' : `First sound is ${sound - 1500} ms over a 1.5 s budget. `) +
        `Largest part: ${biggest[0].toLowerCase()}. ` + (cut > 6 ? 'The agent now often talks over people who were only thinking.' : cut ? 'A few slow speakers still get interrupted.' : 'Nobody is interrupted, and everyone waits for it.')));
  }
  root.append(arch.el, h('div', { class: 'cols' }, h('div', {}, wait.el, net.el, stt.el), h('div', {}, llm.el, tts.el, len.el)),
    ui.toggle('Stream between stages', true, v => { stream = v; draw(); }).el,
    ui.toggle('This turn needs a 1.2 s tool call', false, v => { tool = v; draw(); }).el,
    ui.toggle('Say "let me check" before the tool', false, v => { filler = v; draw(); }).el,
    out, h('p', {}, h('small', {}, 'Simplified: stages are added one after another, the model writes 50 tokens a second, the first sentence is 15 tokens, making a whole reply into speech takes 10 ms a token, "let me check" takes as long to start as a first sentence, and the pause lengths are invented. Measure your own system.')));
  draw();
});
