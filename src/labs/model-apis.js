/* Chapter 4 labs: cost and latency calculator, and broken structured-output cases. */
Course.lab('model-apis-cost', (root, ui) => {
  const { h } = ui;
  // Example prices in US dollars per 1M tokens, copied from the official price pages in December 2026. All editable.
  const presets = {
    haiku: ['Claude Haiku 5.5', 0.10, 0.01, 0.50, 'a small, fast model (price for prompts up to 100,000 tokens)'],
    sonnet: ['Claude Sonnet 5.6', 2, 0.10, 10, 'a mid-size model'],
    local: ['Local model', 0, 0, 0, 'a model on your own machine'],
  };
  const num = (label, value) => {
    const inp = h('input', { type: 'number', min: '0', step: '0.005', inputmode: 'decimal', style: { width: '100%' } });
    inp.value = value; inp.addEventListener('input', draw);
    return { el: h('label', { class: 'field' }, h('span', {}, label), inp), get value() { const v = parseFloat(inp.value); return Number.isFinite(v) && v >= 0 ? v : 0; }, set(v) { inp.value = v; } };
  };
  const pIn = num('Input, $ per 1M tokens', 0.10), pCache = num('Cached input, $ per 1M', 0.01), pOut = num('Output, $ per 1M tokens', 0.50);
  const MIN_CACHE = 1024;                                 // a common minimum; shorter prefixes are not cached
  let presetKey = 'haiku';
  const preset = ui.choice('Example prices', Object.entries(presets).map(([k, v]) => [k, v[0]]), 'haiku', k => { presetKey = k; const p = presets[k]; pIn.set(p[1]); pCache.set(p[2]); pOut.set(p[3]); draw(); });
  const n = v => Math.round(v).toLocaleString('en-US');
  const S = ui.slider({ label: 'Rules and context in every request', min: 100, max: 8000, step: 100, value: 1500, format: v => n(v) + ' tokens', onInput: draw });
  const U = ui.slider({ label: 'One user message', min: 10, max: 500, step: 10, value: 60, format: v => n(v) + ' tokens', onInput: draw });
  const O = ui.slider({ label: 'One answer', min: 50, max: 2000, step: 50, value: 300, format: v => n(v) + ' tokens', onInput: draw });
  const N = ui.slider({ label: 'Turns in one conversation', min: 1, max: 40, value: 6, format: v => v + (v === 1 ? ' turn' : ' turns'), onInput: draw });
  const D = ui.slider({ label: 'Conversations each day', min: 100, max: 50000, step: 100, value: 5000, format: n, onInput: draw });
  const speed = ui.slider({ label: 'Output speed', min: 20, max: 400, step: 10, value: 80, format: v => v + ' tokens/s', onInput: draw });
  const ttft = ui.slider({ label: 'Wait before the first token', min: 100, max: 3000, step: 100, value: 500, format: v => (v / 1000).toFixed(1) + ' s', onInput: draw });
  const cache = ui.toggle('Prompt caching (best case)', false, draw);
  const batch = ui.toggle('Batch API (half price, answer within 24 hours)', false, draw);
  const out = h('div', { 'aria-live': 'polite' });
  const money = v => v === 0 ? '$0' : v >= 100 ? '$' + n(v) : v >= 1 ? '$' + v.toFixed(2) : v >= 0.01 ? '$' + v.toFixed(3) : '$' + v.toFixed(4);
  const small = v => v === 0 ? '$0' : v >= 0.01 ? money(v) : v < 0.000001 ? 'under $0.000001' : '$' + v.toFixed(6).replace(/0+$/, '');

  function compute() {
    const s = S.value, u = U.value, o = O.value, turns = N.value, half = batch.checked ? 0.5 : 1;
    let inTok = 0, cachedTok = 0, outTok = 0, first = 0, last = 0, firstIn = 0, lastIn = 0, inCost = 0, outCost = 0, prefix = s;
    for (let k = 1; k <= turns; k++) {
      const input = s + (k - 1) * (u + o) + u;            // everything is sent again on every turn
      const hit = cache.checked && prefix >= MIN_CACHE ? prefix : 0; // turn 1: the rules; later: all of the previous request
      const ci = ((input - hit) * pIn.value + hit * pCache.value) / 1e6 * half, co = o * pOut.value / 1e6 * half;
      inTok += input; cachedTok += hit; outTok += o; inCost += ci; outCost += co;
      if (k === 1) { first = ci + co; firstIn = input; }
      last = ci + co; lastIn = input; prefix = input;
    }
    return { inTok, cachedTok, outTok, first, last, firstIn, lastIn, inCost, outCost, conv: inCost + outCost, month: (inCost + outCost) * D.value * 30, wait: ttft.value / 1000 + o / speed.value, turns };
  }
  function draw() {
    const o = O.value, r = compute(), total = r.conv || 1, p = presets[presetKey];
    const inPct = r.conv ? Math.round(100 * r.inCost / r.conv) : 0, outPct = r.conv ? 100 - inPct : 0;
    const stats = h('div', { class: 'cols', style: { gridTemplateColumns: 'repeat(auto-fit, minmax(9.5rem, 1fr))' } },
      ui.stat('for the first answer', small(r.first)),
      ui.stat(`for answer number ${r.turns}`, small(r.last)),
      ui.stat('for one whole conversation', small(r.conv)),
      ui.stat('each month (30 days)', money(r.month)),
      ui.stat(batch.checked ? 'batch: no live answer' : 'until the full answer is on screen', batch.checked ? 'up to 24 h' : r.wait.toFixed(1) + ' s'));
    const bars = h('div', {},
      h('p', { style: { margin: '1rem 0 .3rem' } }, h('b', {}, 'Where the money goes in one conversation')),
      ui.bar('Input tokens', r.inCost / total, inPct + '%', 'info'),
      ui.bar('Output tokens', r.outCost / total, outPct + '%', 'msg'),
      h('p', { style: { margin: '1rem 0 .3rem' } }, h('b', {}, 'Input tokens sent')),
      ui.bar('First turn', r.firstIn / r.lastIn, n(r.firstIn), 'mute'),
      ui.bar(`Turn ${r.turns}`, 1, n(r.lastIn), 'info'));
    const notes = [];
    if (pIn.value + pOut.value === 0) notes.push(['info', 'The token price is zero, but a local model is not free. You pay for the machine, the electricity and the person who keeps it running, and none of that is in this sum.']);
    else if (r.turns > 1 && r.lastIn / r.firstIn >= 1.5) notes.push(['msg', `The API has no memory, so turn ${r.turns} sends ${n(r.lastIn)} input tokens, ${(r.lastIn / r.firstIn).toFixed(1)} times the first turn. Over the whole conversation you send ${n(r.inTok)} input tokens to get ${n(r.outTok)} output tokens back.`]);
    else notes.push(['info', `One conversation uses ${n(r.inTok)} input tokens and ${n(r.outTok)} output tokens. ${r.outCost > r.inCost ? 'Output is the bigger part of the bill here.' : 'Input is the bigger part of the bill here, so sending less context saves more than shorter answers.'}`]);
    if (cache.checked && pIn.value > 0) notes.push(r.cachedTok ? ['ok', `Caching serves ${n(r.cachedTok)} of the ${n(r.inTok)} input tokens from the cache. The new message and the latest answer are still new to it. Output costs the same, and one changed byte at the start of the prompt loses the discount.`]
      : ['msg', `No tokens are cached. The repeated start of every request is under ${n(MIN_CACHE)} tokens, a common minimum, so caching saves nothing here.`]);
    if (batch.checked) notes.push(['msg', 'Batch halves the price, but the answer can take up to 24 hours. Use it for evals, summaries and backfills. A person in a chat window cannot wait for it.']);
    else notes.push([r.wait > 8 ? 'bad' : 'info', `The wait is ${(ttft.value / 1000).toFixed(1)} s to the first token plus ${O.value} tokens at ${speed.value} tokens a second. ${o / speed.value > ttft.value / 1000 ? 'Writing the answer is the larger part, so a shorter answer cuts the wait the most and costs less too.' : 'The first token is the larger part here, so a shorter answer helps only a little.'}`]);
    out.replaceChildren(stats, bars, ...notes.map(([t, x]) => ui.verdict(t, x)),
      h('p', { style: { margin: '1rem 0 0', fontSize: '.94rem' } }, `Prices shown: ${p[0]}, ${p[4]}, unless you edited them. Simplified: every turn has the same sizes, caching is the best case (the rules are already cached on turn 1, nothing expires, storing the cache costs nothing extra), a batch still gets the cache discount, which some models do not offer, the first-token wait does not grow with the prompt, and retries cost nothing.`));
  }
  root.append(h('p', {}, h('b', {}, 'Prices. '), 'Start from an example, then type your own numbers from the provider’s price page.'), preset.el,
    h('div', { class: 'cols', style: { gridTemplateColumns: 'repeat(auto-fit, minmax(11rem, 1fr))' } }, pIn.el, pCache.el, pOut.el),
    h('div', { class: 'cols' }, h('div', {}, S.el, U.el, O.el, N.el), h('div', {}, D.el, speed.el, ttft.el, h('div', { class: 'row' }, cache.el), h('div', { class: 'row' }, batch.el))),
    out);
  draw();
});

Course.lab('model-apis-broken', (root, ui) => {
  const { h } = ui;
  const SOURCE = ['Invoice R-1042', 'Desk lamp     13.25 EUR   S', 'Cookbook      18.75 EUR   R', 'Notebook      4.95 EUR    S', 'Postage       2.15 EUR    Z'];
  const mk = (name, price, currency, tax) => ({ name, price, currency, tax });
  const FULL = { invoice_id: 'R-1042', items: [mk('Desk lamp', 13.25, 'EUR', 'standard'), mk('Cookbook', 18.75, 'EUR', 'reduced'), mk('Notebook', 4.95, 'EUR', 'standard'), mk('Postage', 2.15, 'EUR', 'zero')] };
  const show = o => '{\n  "invoice_id": ' + JSON.stringify(o.invoice_id) + ',\n  "items": [\n' + o.items.map(m => '    ' + JSON.stringify(m).replace(/":/g, '": ').replace(/,"/g, ', "')).join(',\n') + '\n  ]\n}';
  const GOOD = show(FULL);
  const cutAt = GOOD.indexOf('"Notebook"') + 5;
  const WRONG = show({ invoice_id: 'R-1042', items: [{ name: 'Desk lamp', price: '13.25 EUR', tax: 'standard' }, mk('Cookbook', 18.75, 'EUR', 'R'), FULL.items[2], FULL.items[3]] });
  const SLIP = show({ ...FULL, items: [mk('Desk lamp', 1325, 'EUR', 'standard'), ...FULL.items.slice(1)] });
  const REFUSE = 'I’m sorry, but I can’t help with processing financial documents.';
  const FENCED = 'Sure! Here is the JSON you asked for:\n```json\n' + GOOD + '\n```\nLet me know if you need anything else.';
  const TRUNC = GOOD.slice(0, cutAt);

  // The real checks. Nothing below is scripted.
  function validate(o) {
    const e = [], isObj = x => x && typeof x === 'object' && !Array.isArray(x);
    if (!isObj(o)) return ['the reply is not a JSON object'];
    for (const k of Object.keys(o)) if (!['invoice_id', 'items'].includes(k)) e.push(`unexpected field "${k}"`);
    if (typeof o.invoice_id !== 'string') e.push('invoice_id must be a string');
    if (!Array.isArray(o.items)) { e.push('items must be a list'); return e; }
    o.items.forEach((m, i) => {
      if (!isObj(m)) return e.push(`items[${i}] must be an object`);
      for (const k of ['name', 'currency']) if (typeof m[k] !== 'string') e.push(`items[${i}].${k} is ${k in m ? 'not a string' : 'missing'}`);
      if (typeof m.price !== 'number') e.push(`items[${i}].price is ${'price' in m ? 'not a number' : 'missing'}`);
      if (!['standard', 'reduced', 'zero'].includes(m.tax)) e.push(`items[${i}].tax must be standard, reduced or zero`);
      for (const k of Object.keys(m)) if (!['name', 'price', 'currency', 'tax'].includes(k)) e.push(`items[${i}] has unexpected field "${k}"`);
    });
    return e;
  }
  function crossCheck(o) { // compare with the source document, the one thing a schema cannot do
    const e = [], rows = SOURCE.length - 1, src = SOURCE.join('\n');
    if (o.items.length !== rows) e.push(`the invoice has ${rows} rows, the JSON has ${o.items.length}`);
    o.items.forEach(m => { if (!new RegExp('(^|[^\\d.])' + String(m.price).replace('.', '\\.') + '([^\\d.]|$)').test(src)) e.push(`the price ${m.price} for ${m.name} is not on the invoice`); });
    return e;
  }
  function check(text) {
    const r = { parse: null, schema: null, cross: null, ok: false };
    let o; try { o = JSON.parse(text); r.parse = []; } catch (err) { r.parse = [String(err.message).slice(0, 90)]; return r; }
    r.schema = validate(o); if (r.schema.length) return r;
    r.cross = crossCheck(o); r.ok = !r.cross.length; return r;
  }
  // Two real "repairs" that work on text only.
  function strip(text) { const a = text.indexOf('{'), b = text.lastIndexOf('}'); return a >= 0 && b > a ? text.slice(a, b + 1) : text; }
  function closeBrackets(text) { // drop the unfinished item, then close whatever is still open
    const stack = []; let inStr = false, esc = false, safe = -1, safeStack = [];
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
      if (c === '"') inStr = true; else if (c === '{' || c === '[') stack.push(c === '{' ? '}' : ']');
      else if (c === '}' || c === ']') { stack.pop(); safe = i + 1; safeStack = stack.slice(); }
    }
    if (!stack.length || safe < 0) return text;
    return text.slice(0, safe) + '\n  ' + safeStack.reverse().join('\n');
  }

  const CAUSES = [['wrap', 'Extra text around the JSON'], ['cut', 'Cut off by the token limit'], ['shape', 'Does not match the schema'], ['refuse', 'The model declined'], ['facts', 'Right shape, wrong facts'], ['fine', 'Nothing is wrong']];
  const REPAIRS = [['accept', 'Use it as it is'], ['strip', 'Strip the text around it'], ['close', 'Drop the unfinished item, close the brackets'], ['retry', 'Retry once, sending the error'], ['more', 'Retry with a higher token limit'], ['fallback', 'Use the planned fallback instead']];
  // again: the scripted second reply for "retry" and "more". The lab has no model, so these are written by hand and labelled.
  const CASES = [
    { name: 'Case 1', finish: 'stop', text: FENCED, cause: 'wrap', best: ['strip', 'retry'], again: { retry: GOOD, more: FENCED },
      why: 'The JSON is fine. The model wrapped it in a sentence and a code fence, so the parser fails on the very first character.',
      notes: { strip: 'It works, and it is a common trick. It is still a patch: the lasting fix is schema-constrained output, where the provider cannot send the wrapper at all.', retry: 'It works, but you paid for a second call to remove a wrapper that three lines of code can remove.', more: 'The token limit was never the problem, so the same reply comes back.', close: 'Every bracket is already closed, so nothing changed.' } },
    { name: 'Case 2', finish: 'length', text: TRUNC, cause: 'cut', best: ['more'], again: { retry: TRUNC, more: GOOD },
      why: 'finish_reason is "length". The model was still writing when it reached the token limit. You could have known this before parsing anything.',
      notes: { close: 'This is the dangerous one. The repaired text parses and matches the schema, yet two of the four items are gone. Only the comparison with the source invoice notices. A JSON repair library turns a loud failure into a quiet loss of data.', retry: 'The same limit gives the same cut. A retry can only help if something changes.', more: 'The right fix. The reply now has room to finish. Set the limit from the largest real invoice you expect, not from a typical one.', fallback: 'Safe, but the user loses a result that one better call would have produced.', strip: 'Cutting at the last closing bracket still leaves the list and the object open.' } },
    { name: 'Case 3', finish: 'stop', text: WRONG, cause: 'shape', best: ['retry'], again: { retry: GOOD, more: WRONG },
      why: 'It is valid JSON, so JSON mode would call this a success. But a number arrived as text with its unit inside, a field is missing, and a tax class is not one of the three allowed words.',
      notes: { retry: 'The right fix when you cannot use schema-constrained output. The model sees exactly which fields failed and corrects them. Allow one retry, not a loop.', more: 'More tokens do not change the shape. The same reply comes back.', accept: 'Your code would now do arithmetic on the text "13.25 EUR", or treat the unknown tax class "R" as something else. Never guess a default for a tax class.' } },
    { name: 'Case 4', finish: 'stop', text: REFUSE, cause: 'refuse', best: ['fallback'], again: { retry: REFUSE, more: REFUSE },
      why: 'The model declined, and it did so with HTTP 200 and a normal finish reason. Some APIs mark this in a separate refusal field or stop reason; with others, a failed parse is your only sign.',
      notes: { fallback: 'Right. A refusal is an answer, not a glitch. Serve the safe fixed text, count the event, and look at why your prompt triggered it.', retry: 'The same request gets the same refusal. Sending it again and again uses up your rate limit and can cost money.', more: 'A refusal is not a length problem.' } },
    { name: 'Case 5', finish: 'stop', text: SLIP, cause: 'facts', best: ['fallback', 'retry'], again: { retry: GOOD, more: SLIP },
      why: 'The JSON parses and matches the schema perfectly. The desk lamp costs 1325 where the invoice says 13.25. No schema can know that. Only a check against the source catches it.',
      notes: { accept: 'This is how a wrong payment goes out. Every automatic check about shape was green.', fallback: 'Right when money is involved: if a number cannot be traced to the source, do not use it. Send the invoice to a person to check.', retry: 'It can work, because the error message names the bad value. But a second guess is still a guess. Run the same source check on it, as the lab just did.' } },
    { name: 'Case 6', finish: 'stop', text: GOOD, cause: 'fine', best: ['accept'], again: { retry: GOOD, more: GOOD },
      why: 'It finished, it parses, it matches the schema, and every price is on the invoice. The third check is simple: it compares the row count and the numbers, so it would miss two swapped prices or a wrong tax class. Most replies look like this, which is why the other five are easy to forget.',
      notes: { accept: 'Right. All three checks pass, so the typed object can go to the rest of your code.', fallback: 'Safe but wasteful: you threw away a correct result.', retry: 'A second call for a reply that was already correct doubles the cost and the wait.', more: 'A second call for a reply that was already correct doubles the cost and the wait.' } },
  ];
  let idx = 0, token = 0; const done = CASES.map(() => null);
  const body = h('div');
  const pre = text => h('pre', { tabindex: '0', style: { maxHeight: '19rem', whiteSpace: 'pre', fontSize: '.86rem' } }, h('code', {}, text));
  function checkList(r, finish) {
    const row = (label, errs, skip) => errs == null ? h('li', {}, h('b', {}, label + ': '), 'not run, ' + skip)
      : h('li', { class: errs.length ? 'is-bad' : 'is-ok' }, h('b', {}, label + ': '), errs.length ? 'FAIL. ' + errs.slice(0, 3).join('; ') + (errs.length > 3 ? `; and ${errs.length - 3} more` : '') : 'PASS');
    return h('ul', { class: 'log' },
      h('li', { class: finish === 'stop' ? '' : 'is-msg' }, h('b', {}, 'finish_reason: '), `"${finish}"`),
      row('1. Valid JSON', r.parse), row('2. Matches the schema', r.schema, 'because step 1 failed'), row('3. Prices match the invoice', r.cross, 'because an earlier step failed'));
  }
  function render() {
    const c = CASES[idx], my = ++token, result = h('div', { 'aria-live': 'polite' });
    const cause = ui.choice('Cause', CAUSES, null), repair = ui.choice('Repair', REPAIRS, null);
    const counter = h('span'), count = () => counter.replaceChildren(`${done.filter(x => x === true).length} solved, ${done.filter(x => x !== null).length} tried`);
    count();
    function apply() {
      if (my !== token) return;
      if (!cause.value || !repair.value) { result.replaceChildren(ui.verdict('msg', 'Choose one cause and one repair first.')); return; }
      const rep = repair.value; let after = c.text, finish = c.finish, label = 'The reply after your repair';
      if (rep === 'strip') after = strip(c.text);
      else if (rep === 'close') after = closeBrackets(c.text);
      else if (rep === 'retry' || rep === 'more') { after = c.again[rep]; finish = after === TRUNC ? 'length' : 'stop'; label = 'Second reply (scripted: this lab has no model behind it)'; }
      const kids = [];
      const causeOk = cause.value === c.cause;
      kids.push(ui.verdict(causeOk ? 'ok' : 'bad', h('b', {}, causeOk ? 'Diagnosis right. ' : `Diagnosis: not quite. It is “${CAUSES.find(x => x[0] === c.cause)[1].toLowerCase()}”. `), c.why));
      let pass, tone, text;
      if (rep === 'fallback') { pass = false; tone = c.best.includes(rep) ? 'ok' : 'msg'; text = 'No model output is used. The person gets the reply you planned for this moment.'; }
      else {
        const r = check(after); pass = r.ok;
        kids.push(h('p', { style: { margin: '1rem 0 .3rem' } }, h('b', {}, label)), pre(after), checkList(r, finish));
        const firstFail = r.parse.length ? 'it is still not JSON' : r.schema.length ? 'it still breaks the schema' : r.cross && r.cross.length ? 'the prices do not match the invoice' : '';
        tone = pass ? (c.best.includes(rep) ? 'ok' : 'msg') : 'bad';
        text = pass ? 'All three checks pass now.' : rep === 'accept' && !r.parse.length && !r.schema.length ? 'Your code accepted it, because the shape is right. But ' + firstFail + '.' : 'This did not fix it: ' + firstFail + '.';
      }
      if (c.notes[rep]) text += ' ' + c.notes[rep];
      const good = causeOk && c.best.includes(rep);
      if (!c.best.includes(rep) && tone !== 'bad') text += ` A better choice here: “${REPAIRS.find(x => x[0] === c.best[0])[1].toLowerCase()}”.`;
      kids.push(ui.verdict(tone, h('b', {}, 'Repair: '), text));
      done[idx] = good || done[idx] === true; count();
      const s = done.filter(x => x === true).length;
      kids.push(h('p', { style: { margin: '1rem 0 0' } }, `Solved with the right cause and a good repair: ${s} of ${CASES.length}. `, s === CASES.length ? 'Notice the order that worked every time: finish reason first, then JSON, then schema, then the facts.' : 'Try another repair on this case, or move on.'));
      result.replaceChildren(...kids);
    }
    const first = check(c.text);
    body.replaceChildren(
      h('div', { class: 'row', style: { margin: '1rem 0' } }, ui.button('Previous case', () => { idx = (idx + CASES.length - 1) % CASES.length; render(); }), h('span', { class: 'pill' }, `${c.name} of ${CASES.length}`), ui.button('Next case', () => { idx = (idx + 1) % CASES.length; render(); }), counter),
      h('p', { style: { margin: '0 0 .3rem' } }, h('b', {}, 'What the model sent back')), pre(c.text),
      h('p', { style: { margin: '1rem 0 .3rem' } }, h('b', {}, 'What your three checks say')), checkList(first, c.finish),
      h('p', { style: { margin: '1rem 0 .3rem' } }, h('b', {}, 'What is the cause?')), cause.el,
      h('p', { style: { margin: '1rem 0 .3rem' } }, h('b', {}, 'What do you do about it?')), repair.el,
      ui.button('Apply the repair', apply, true), result);
  }
  root.append(
    h('p', {}, 'Your code asked a model to copy an invoice into JSON. The last letter in each row is the tax class: S standard, R reduced, Z zero. The invoice and the replies are invented for this lab.'),
    h('div', { class: 'cols' },
      h('div', { style: { minWidth: '0' } }, h('p', { style: { margin: '0 0 .3rem' } }, h('b', {}, 'The source invoice')), pre(SOURCE.join('\n'))),
      h('div', { style: { minWidth: '0' } }, h('p', { style: { margin: '0 0 .3rem' } }, h('b', {}, 'The schema you asked for')), pre('invoice_id: string\nitems:      list of\n  name:     string\n  price:    number\n  currency: string\n  tax:      standard | reduced | zero\nno other fields allowed'))),
    body);
  render();
});
