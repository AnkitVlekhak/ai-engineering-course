/* Chapter 1 labs. Every number shown is computed from the sliders and the assumption tables below. */
Course.lab('map-choose', (root, ui) => {
  const { h } = ui;
  const money = v => v >= 1e9 ? '$' + (v / 1e9).toFixed(1) + 'B' : v >= 1e6 ? '$' + (v / 1e6).toFixed(1) + 'M' : v >= 10000 ? '$' + Math.round(v / 1000) + 'k' : v >= 100 ? '$' + Math.round(v).toLocaleString('en-US') : '$' + v.toFixed(v >= 10 ? 0 : 2);
  const count = v => v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 10000 ? Math.round(v / 1000) + 'k' : Math.round(v).toLocaleString('en-US');
  const DAY = 300, MONTHS = 12, LLM_CALL = 0.005, LEAK = .1; // LEAK: share of unfamiliar requests that a rule still matches, wrongly
  /* ceil = accuracy when the input is perfectly predictable, by kind of task. drop = share of accuracy lost at full variety. */
  const A = {
    rules: { name: 'Rules', ceil: { compute: .999, label: .99, lookup: .99, write: .97 }, drop: .9, call: 0, host: 0, wait: '1 ms', days: v => 1 + 30 * v },
    search: { name: 'Search', ceil: { compute: .4, label: .8, lookup: .93, write: .6 }, drop: .2, call: 0, host: 50, wait: '50 ms', days: () => 5 },
    ml: { name: 'Classifier', ceil: { compute: .6, label: .95, lookup: .85, write: .5 }, drop: .15, call: 0, host: 50, wait: '20 ms', days: () => 12 },
    llm: { name: 'LLM', ceil: { compute: .97, label: .96, lookup: .95, write: .96 }, drop: .1, call: LLM_CALL, host: 0, wait: '2 s', days: () => 5 },
  };
  const TASKS = {
    range: { label: 'Flag a reading outside its range', kind: 'compute', v: 0, e: 50, n: 2000, about: 'The input is a number and a normal range from a sensor file. The output is yes or no.' },
    route: { label: 'Send a message to the right section', kind: 'label', v: 60, e: 0.2, n: 20000, about: 'The input is free text. The output is one label out of a few.' },
    faq: { label: 'Answer a delivery question', kind: 'lookup', v: 50, e: 1, n: 5000, about: 'The input is free text. The answer already exists in a help page.' },
    explain: { label: 'Explain a bill in friendly words', kind: 'write', v: 80, e: 20, n: 2000, about: 'The input is free text plus the customer\'s bill. The output is new text.' },
  };
  const sig = x => +x.toPrecision(2);
  const eVal = p => sig(0.01 * Math.pow(10, p / 20)), nVal = p => sig(10 * Math.pow(10, p / 20));
  const ePos = v => Math.round(20 * Math.log10(v / 0.01)), nPos = v => Math.round(20 * Math.log10(v / 10));
  let task = 'route';
  const out = h('div'), about = h('p', { class: 'pill' });
  const sv = ui.slider({ label: 'Input variety', min: 0, max: 100, step: 5, value: 60, format: v => v === 0 ? '0% (fixed fields)' : v === 100 ? '100% (anything)' : v + '%', onInput: draw });
  const se = ui.slider({ label: 'Cost of one wrong answer', min: 0, max: 100, step: 1, value: ePos(0.2), format: p => money(eVal(p)), onInput: draw });
  const sn = ui.slider({ label: 'Requests a day', min: 0, max: 100, step: 1, value: nPos(20000), format: p => count(nVal(p)), onInput: draw });
  const pick = ui.choice('Task', Object.entries(TASKS).map(([k, t]) => [k, t.label]), task, k => { task = k; const t = TASKS[k]; sv.set(t.v); se.set(ePos(t.e)); sn.set(nPos(t.n)); draw(); });

  function compute() {
    const kind = TASKS[task].kind, v = sv.value / 100, E = eVal(se.value), month = nVal(sn.value) * 30, lost = Math.pow(v, 1.2);
    const rows = Object.entries(A).map(([id, a]) => {
      const acc = a.ceil[kind] * (1 - a.drop * lost), days = a.days(v);
      return { id, name: a.name, err: 1 - acc, run: a.host + a.call * month, days, wait: a.wait, poor: a.ceil[kind] < .7 };
    });
    /* Rules answer the share they cover. Of the rest, LEAK gets a confident wrong rule match and the model gets what is left. */
    const cover = 1 - A.rules.drop * lost, llm = rows[3], leak = (1 - cover) * LEAK, toModel = 1 - cover - leak;
    rows.push({ id: 'both', name: 'Rules first, then LLM', err: cover * (1 - A.rules.ceil[kind]) + leak + toModel * llm.err, run: toModel * month * LLM_CALL, days: 2 + 10 * v + 5, wait: Math.round((1 - toModel) * 100) + '% in 1 ms, the rest in 2 s' });
    rows.forEach(r => { r.wrong = r.err * month; r.harm = r.wrong * E; r.build = r.days * DAY / MONTHS; r.total = r.harm + r.run + r.build; });
    return { rows, E, month, v, kind };
  }
  function draw() {
    const { rows, E, month, v } = compute();
    about.textContent = TASKS[task].about;
    const best = rows.reduce((a, b) => b.total < a.total ? b : a), max = Math.max(...rows.map(r => r.total));
    out.replaceChildren(
      h('p', {}, h('b', {}, count(month) + ' requests a month. '), 'Bar: total monthly cost = wrong answers + running + building (spread over a year).'),
      h('div', {}, rows.map(r => h('div', { style: { margin: '0 0 .9rem' } },
        ui.bar(r.name, r.total / max, money(r.total), r === best ? '' : 'mute'),
        h('small', {}, r === best ? h('b', { class: 'pill is-ok' }, 'Lowest total') : null, r === best ? ' ' : '',
          `${count(r.wrong)} wrong a month (${(r.err * 100).toFixed(r.err < .01 ? 2 : 1)}%), costing ${money(r.harm)}. Running ${money(r.run)}. About ${Math.round(r.days)} days to build. Wait: ${r.wait}.`,
          r.poor ? h('b', {}, ' Poor fit for this kind of task.') : null)))),
      verdict(rows, best, E, v));
  }
  function verdict(rows, best, E, v) {
    const pct = r => (r.err * 100).toFixed(r.err < .01 ? 2 : 1), next = rows.filter(r => r !== best).reduce((a, b) => b.total < a.total ? b : a);
    if (E >= 50 && best.err * E >= 2.5) return ui.verdict('bad', `Even the cheapest choice, ${best.name}, is wrong ${pct(best)} times in 100, at ${money(E)} each. No automatic method is good enough here on its own. Narrow the task, add a human check, or return a fixed safe answer when unsure.`);
    /* why it wins: the part of the bill where it saves most against the runner-up */
    const why = [['wrong answers', next.harm - best.harm], ['running cost', next.run - best.run], ['building cost', next.build - best.build]].reduce((a, b) => b[1] > a[1] ? b : a);
    const close = v > 0 && next.total < best.total * 1.15 ? ' That is a close call: these inputs are too rough to separate the two, so test both on real examples.' : '';
    const note = {
      rules: v <= .1 ? 'The input is predictable, and you can read exactly why each answer was given.' : `But they are wrong ${pct(best)} times in 100. They win only because mistakes are cheap or traffic is low.`,
      search: 'It shows an existing page, so nothing is generated and nothing can be invented. Mistakes must stay cheap for this to hold.',
      ml: 'The catch is not in the bar: it needs many labelled examples before it works at all.',
      llm: 'It copes best with varied input. Lower the variety or the cost of a mistake and check again.',
      both: 'Rules answer the predictable part instantly, and the model handles most of the rest.',
    }[best.id];
    return ui.verdict('ok', `Lowest total: ${best.name}. Next is ${next.name}, ${money(next.total - best.total)} a month more. The biggest saving is in ${why[0]} (${money(why[1])}). ${note}${close}`);
  }
  const notes = h('details', {}, h('summary', {}, 'What this model assumes (it is a model, not a measurement)'),
    h('ul', {},
      h('li', {}, 'Accuracy = best-case accuracy for this kind of task × (1 − drop × variety^1.2). Drop is 0.9 for rules, 0.2 for search, 0.15 for a classifier trained on plenty of examples, 0.1 for an LLM. These numbers are invented to show the shape. Real ones come from your own evals.'),
      h('li', {}, 'Best-case accuracy depends on the task. Example: a classifier can only pick a label, so it scores 0.50 on writing tasks, and an LLM scores 0.97 on exact comparisons because it sometimes slips on numbers.'),
      h('li', {}, 'LLM run cost is $0.005 a call: 1,000 tokens in and 300 out at $2 and $10 per million tokens, a mid-priced model on a public price list checked in December 2026. Search and classifier cost a flat $50 a month to host.'),
      h('li', {}, 'Build time costs $300 a day, spread over 12 months. Rules need 1 day plus 30 days × variety, because every new way of asking needs a new rule.'),
      h('li', {}, 'In the mix, rules pass on what they do not recognise. For 1 in 10 of those requests a rule matches anyway and gives a wrong answer. Measure this in your own system.'),
      h('li', {}, 'Every wrong answer costs the same here. In real life a few kinds of wrong answer cost far more than the rest. The verdict turns red when a wrong answer costs $50 or more and the expected harm is $2.50 or more a request. That line is our choice, so set your own.')));
  root.append(h('p', {}, h('b', {}, 'Pick a task, then move the sliders')), pick.el, about, h('div', { class: 'cols', style: { marginTop: '1rem' } }, sv.el, se.el, sn.el), out, notes);
  draw();
});

Course.lab('map-budget', (root, ui) => {
  const { h } = ui;
  const M = { small: { first: 400, tps: 80, wrong: .08, pin: .10, pout: .50, label: 'Small model' }, large: { first: 900, tps: 50, wrong: .03, pin: 8, pout: 40, label: 'Large model' } };
  const OUT = 300, SENTENCE = 25;
  let size = 'small';
  const out = h('div');
  const model = ui.choice('Model size', [['small', 'Small model'], ['large', 'Large model']], size, v => { size = v; draw(); });
  const facts = ui.toggle('Find facts first (search)', false, draw);
  const guard = ui.toggle('Input check with a small model', false, draw);
  const check = ui.toggle('Check the answer before showing it', false, draw);
  const stream = ui.toggle('Stream the answer', false, draw);
  function draw() {
    const m = M[size];
    const before = 50 + 5 + (guard.checked ? 150 : 0) + (facts.checked ? 200 : 0);       // arrive, rules, optional steps
    const tokensIn = 600 + (facts.checked ? 600 : 0);
    const full = before + m.first + OUT / m.tps * 1000 + (check.checked ? 100 : 0);
    const first = !stream.checked ? full : check.checked ? before + m.first + SENTENCE / m.tps * 1000 + 100 : before + m.first;
    const cost = (tokensIn * m.pin + OUT * m.pout) / 1e6 * 1000;
    const wrongMade = m.wrong * (facts.checked ? .4 : 1) * 1000;
    const wrongShown = wrongMade * (check.checked ? .3 : 1);
    const blocked = wrongMade - wrongShown;
    const n1 = x => x < 20 ? x.toFixed(1) : String(Math.round(x));
    const unsafe = 10 * (guard.checked ? .05 : .4);
    const sec = ms => (ms / 1000).toFixed(1) + ' s';
    const unchecked = stream.checked && !check.checked;
    out.replaceChildren(
      ui.bar('First words', first / 8000, sec(first), first > 3000 ? 'bad' : first > 1500 ? 'msg' : ''),
      ui.bar('Full answer', full / 8000, sec(full), 'info'),
      ui.bar('Cost per 1,000', cost / 22, '$' + cost.toFixed(2), cost > 5 ? 'bad' : ''),
      ui.bar('Wrong per 1,000', wrongShown / 80, n1(wrongShown), wrongShown > 30 ? 'bad' : wrongShown > 10 ? 'msg' : ''),
      ui.bar('Fixed replies', blocked / 80, n1(blocked), 'info'),
      ui.bar('Unsafe per 1,000', unsafe / 4, unsafe.toFixed(1), unsafe > 2 ? 'bad' : ''),
      ui.verdict(
        unchecked ? 'bad' : wrongShown > 30 || unsafe > 2 || first > 3000 ? 'msg' : 'ok',
        unchecked ? 'Fast first words, but people read text that nothing has checked. Once a sentence is on screen you cannot take it back. Turn on the answer check and see what the first words cost.'
          : wrongShown > 30 ? `About ${Math.round(wrongShown)} in 1,000 people see a wrong answer. Try each fix alone: facts, a larger model, an answer check. Compare what each one costs in time and money.`
            : unsafe > 2 ? `Wrong answers are down to ${n1(wrongShown)} in 1,000, but ${unsafe.toFixed(1)} unsafe messages in 1,000 still get past the rules. Turn on the input check and see what it adds to the wait.`
            : first > 3000 ? `The checks are in place, but the user stares at a blank screen for ${sec(first)}. Streaming checked sentences cuts the wait without showing unchecked text.`
              : `A workable balance: first words in ${sec(first)}, ${n1(wrongShown)} wrong and ${n1(blocked)} fixed replies in 1,000, $${cost.toFixed(2)} per 1,000 messages. Now ask which of these numbers your product can relax.`));
  }
  const notes = h('details', {}, h('summary', {}, 'What this model assumes'),
    h('ul', {},
      h('li', {}, 'Invented but realistic in shape: small model 0.4 s to first token, 80 tokens a second, wrong 8% of the time. Large model 0.9 s, 50 tokens a second, wrong 3%. Answers are 300 tokens. Measure your own.'),
      h('li', {}, 'Prices per million tokens in and out: small $0.10 and $0.50, large $8 and $40 (one public price list, checked December 2026). The prompt is 600 tokens, plus 600 when facts are added.'),
      h('li', {}, 'Search adds 0.2 s and removes 60% of wrong answers. The answer check adds 0.1 s and catches 70% of wrong answers. Each one it catches becomes a fixed reply (the bar counts them per 1,000). It is plain code, so it has no price per call. With streaming it waits for one full sentence (25 tokens) before sending.'),
      h('li', {}, '10 in 1,000 messages are unsafe. Rules alone stop 60% of them. Rules plus a small model stop 95% and add 0.15 s. That small model runs on your own server, and its hosting cost is not counted here.')));
  root.append(model.el, h('div', { class: 'cols', style: { margin: '0 0 1rem' } }, h('div', {}, facts.el, guard.el), h('div', {}, check.el, stream.el)), out, notes);
  draw();
});
