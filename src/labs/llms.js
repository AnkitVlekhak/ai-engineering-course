/* Lab 1: sampling playground. Real softmax, temperature, top-k and top-p over an invented distribution. */
Course.lab('llms-sampling', (root, ui) => {
  const { h } = ui;
  // kind: good = fits the facts in the prompt, bad = wrong or made up, vague = neither
  const CASES = {
    knows: {
      prompt: 'The board lists train 12 and marks it LATE. So train 12 is',
      about: 'The answer is in the prompt, so one token gets a much higher score than the rest.',
      badName: 'a wrong label',
      toks: [['late', 5.0, 'good'], ['delayed', 3.4, 'good'], ['somewhere', 2.6, 'vague'], ['early', 1.8, 'bad'], ['punctual', 1.3, 'bad'],
        ['not', 0.9, 'vague'], ['ready', 0.4, 'bad'], ['unknown', -0.2, 'vague'], ['42', -0.9, 'bad'], ['banana', -2.5, 'bad']],
    },
    guess: {
      prompt: 'Your electricity bill last March was',
      about: 'Nothing in the prompt holds this number. Many tokens look equally likely, and the best score belongs to an invented number.',
      badName: 'a made-up number',
      toks: [['42', 2.3, 'bad'], ['not', 2.1, 'good'], ['38', 2.0, 'bad'], ['around', 1.7, 'vague'], ['55', 1.6, 'bad'],
        ['high', 1.3, 'vague'], ['61', 1.2, 'bad'], ['normal', 1.0, 'vague'], ['unknown', 0.7, 'good'], ['12', 0.5, 'bad']],
    },
  };
  const TAG = { good: 'fits', bad: 'wrong', vague: 'vague' };
  const TONE = { good: '', bad: 'bad', vague: 'info' };
  let which = 'knows', seed = 7, draws = 0;

  /* The real computation. Order: temperature, softmax, top-k, top-p, renormalise. */
  function probs(logits, T, k, p) {
    const n = logits.length, order = logits.map((_, i) => i).sort((a, b) => logits[b] - logits[a] || a - b);
    let pr;
    if (T === 0) { pr = logits.map(() => 0); pr[order[0]] = 1; }
    else {
      const z = logits.map(x => x / T), m = Math.max(...z), e = z.map(x => Math.exp(x - m)), s = e.reduce((a, b) => a + b, 0);
      pr = e.map(x => x / s);
    }
    const raw = pr.slice(), keep = pr.map(() => false);
    let cum = 0;
    order.forEach((i, rank) => { if (rank < k && (rank === 0 || p >= 1 || cum < p) && pr[i] > 0) keep[i] = true; cum += pr[i]; });
    const kept = pr.map((x, i) => keep[i] ? x : 0), tot = kept.reduce((a, b) => a + b, 0);
    return { final: kept.map(x => x / tot), raw, keep, n };
  }
  function sample(pr, rnd) { let r = rnd(), i = 0; for (; i < pr.length - 1; i++) { r -= pr[i]; if (r < 0) break; } return i; }

  const temp = ui.slider({ label: 'Temperature', min: 0, max: 2, step: 0.1, value: 1, format: v => v === 0 ? '0 (greedy)' : v.toFixed(1), onInput: () => draw(true) });
  const topk = ui.slider({ label: 'Top-k', min: 1, max: 10, step: 1, value: 10, format: v => v === 10 ? 'off (all 10)' : 'best ' + v, onInput: () => draw(true) });
  const topp = ui.slider({ label: 'Top-p', min: 0.05, max: 1, step: 0.05, value: 1, format: v => v >= 1 ? 'off (1.00)' : v.toFixed(2), onInput: () => draw(true) });
  const pick = ui.choice('Situation', [['knows', 'The answer is in the prompt'], ['guess', 'The model has to guess']], 'knows', v => { which = v; draw(true); });
  const reuse = ui.toggle('Reuse the same random seed', true, () => {});
  const promptBox = h('p', { class: 'screen', style: { minHeight: '0' } });
  const bars = h('div'), stats = h('div', { class: 'cols' }), drawn = h('div', { 'aria-live': 'polite' }), end = h('div');
  const pct = x => (x * 100 >= 99.95 ? '100' : x * 100 < 0.05 && x > 0 ? '<0.1' : (x * 100).toFixed(1)) + '%';

  function draw(fresh) {
    const c = CASES[which], r = probs(c.toks.map(t => t[1]), temp.value, topk.value, topp.value);
    if (fresh) draws = 0;
    promptBox.replaceChildren(h('b', {}, 'Prompt so far: '), c.prompt, ' ', h('span', { class: 'pill is-msg' }, '?'), h('br'), h('small', {}, c.about));
    bars.replaceChildren(...c.toks.map((t, i) => {
      const b = ui.bar('', r.final[i], r.keep[i] ? pct(r.final[i]) : 'removed', r.keep[i] ? TONE[t[2]] : 'mute');
      b.firstChild.replaceChildren(h('code', {}, t[0]), ' ', h('small', {}, TAG[t[2]]));
      return b;
    }));
    const kept = r.keep.filter(Boolean).length, top = Math.max(...r.final);
    const ent = -r.final.reduce((a, x) => a + (x > 0 ? x * Math.log(x) : 0), 0);
    const pBad = r.final.reduce((a, x, i) => a + (c.toks[i][2] === 'bad' ? x : 0), 0);
    stats.replaceChildren(ui.stat('tokens still possible', kept + ' of 10'), ui.stat('chance of the top token', pct(top)),
      ui.stat('effective choices (1 = always the same, 10 = all equal)', Math.exp(ent).toFixed(1)), ui.stat('chance of ' + c.badName, pct(pBad)));
    const rnd = ui.rng(seed), out = Array.from({ length: 24 }, () => sample(r.final, rnd));
    const nBad = out.filter(i => c.toks[i][2] === 'bad').length, kinds = new Set(out).size;
    drawn.replaceChildren(
      h('p', {}, h('b', {}, '24 runs of the same prompt (seed ' + seed + '): '), out.map(i => [h('span', { class: 'pill ' + (c.toks[i][2] === 'bad' ? 'is-bad' : c.toks[i][2] === 'good' ? 'is-ok' : 'is-info') }, c.toks[i][0]), ' '])),
      h('p', {}, kinds + (kinds === 1 ? ' distinct token. ' : ' distinct tokens. ') + nBad + ' of 24 are ' + (which === 'knows' ? 'wrong labels' : 'made-up numbers') + '.' +
        (draws > 0 && reuse.checked ? ' You drew again with the same seed and settings, so you got exactly the same 24 tokens.' : draws > 0 ? ' New seed, new draws, same probabilities.' : '')));
    const topBad = c.toks[r.final.indexOf(top)][2] === 'bad';
    let v;
    if (kept === 1) v = topBad
      ? ['bad', 'Only one token can be picked now, so every run gives the same answer. Here that answer is an invented number, 24 times out of 24. These settings make the model consistent. They do not make it correct.']
      : ['ok', 'Only one token can be picked now, so every run gives the same answer, and here it fits the facts. This is the right setting for classification and extraction. It gives one phrasing only.'];
    else if (pBad >= 0.3) v = ['bad', 'About ' + Math.round(pBad * 100) + ' in 100 runs pick ' + c.badName + '. ' + (which === 'guess'
      ? 'No setting of these three sliders fixes this, because the facts are missing from the prompt. The cure is to supply the number or to let the model say it does not know.'
      : 'The scores were fine. The sampling settings flattened them until weak tokens got a real chance. Lower the temperature or cut the tail with top-p.')];
    else if (pBad >= 0.05) v = ['msg', 'About ' + Math.max(1, Math.round(pBad * 100)) + ' in 100 runs pick ' + c.badName + '. At 10,000 messages a day that is ' + Math.round(pBad * 10000).toLocaleString('en') + ' bad picks a day. ' + (temp.value > 1 ? 'The high temperature lifted the weak tokens, so top-p alone may not remove them. Bring the temperature back to 1 or below first.' : 'Try top-p 0.9 to cut the tail without removing all variety.')];
    else if (top > 0.98) v = ['ok', 'Nearly every run picks the same token (' + pct(top) + '), and here it fits the facts. Good for labels, but almost no variety is left.'];
    else v = ['ok', 'The risky tail is nearly gone (' + pct(pBad) + ') and ' + kept + ' tokens are still possible, so wording can vary. ' + (kept < 10 ? 'Grey bars were removed before the draw, and the rest were scaled up to add to 100%.' : 'No token was removed. Temperature alone did this.')];
    end.replaceChildren(ui.verdict(v[0], v[1]));
  }
  const again = ui.button('Draw 24 again', () => { draws++; if (!reuse.checked) seed++; draw(false); }, true);
  root.append(pick.el, promptBox, h('div', { class: 'cols' }, h('div', {}, temp.el, topk.el, topp.el,
    h('p', {}, h('small', {}, 'Scores (logits) are invented for teaching. The maths is real: scores divided by temperature, softmax, keep the best k, keep the smallest set that reaches p, rescale to 100%. A real model does this over 100,000 or more tokens.'))),
  h('div', {}, bars)), stats, h('div', { class: 'row', style: { marginTop: '1rem' } }, again, reuse.el), drawn, end);
  draw(true);
});

/* Lab 2: byte-pair encoding. Learns real merges from a tiny invented corpus, then encodes what you type. */
Course.lab('llms-bpe', (root, ui) => {
  const { h } = ui;
  const enc = new TextEncoder(), dec = new TextDecoder('utf-8', { fatal: true });
  const EN = 'My train is late and my bus is late. What should I do now? The next train is slow and I feel tired. ' +
    'Is this normal for a Sunday? What does the board say about my train? Should I take the bus to the airport? ' +
    'How long is the wait? What is the best way to the city? I feel better when I travel early. What should I do about my ticket? ' +
    'Is my ticket normal? What does late mean for my refund? Should I ask the staff about this? What train is good for me?';
  const HG = 'Meri bus late hai aur mujhe jaldi jaana hai. Mujhe kya karna chahiye? Kya yeh normal hai? Meri ticket kho gayi hai. ' +
    'Mujhe kahan jaana chahiye? Board par kya likha hai? Kya mujhe staff se poochna chahiye? Meri train late kyun hai?';
  const HI = 'मेरी बस लेट है और मुझे जल्दी जाना है। मुझे क्या करना चाहिए? क्या यह सामान्य है? मेरी टिकट खो गई है। ' +
    'मुझे कहाँ जाना चाहिए? बोर्ड पर क्या लिखा है? क्या मुझे स्टाफ से पूछना चाहिए? मेरी ट्रेन लेट क्यों है?';
  const CORPUS = { en: EN, mix: EN.slice(0, 230) + ' ' + HG + ' ' + HI };
  const SAMPLE = { en: 'My train is late. What should I do?', hg: 'Meri train late hai. Mujhe kya karna chahiye?', hi: 'मेरी ट्रेन लेट है। मुझे क्या करना चाहिए?' };
  const MAXM = 150;

  function merge(ids, a, b, id) { const out = []; for (let i = 0; i < ids.length; i++) { if (i + 1 < ids.length && ids[i] === a && ids[i + 1] === b) { out.push(id); i++; } else out.push(ids[i]); } return out; }
  function train(text) {
    let ids = [...enc.encode(text)]; const rules = [], vocab = Array.from({ length: 256 }, (_, i) => [i]);
    for (let id = 256; id < 256 + MAXM; id++) {
      const count = new Map(); let best = null, bn = 1;
      for (let i = 0; i + 1 < ids.length; i++) { const key = ids[i] * 4096 + ids[i + 1]; count.set(key, (count.get(key) || 0) + 1); }
      for (const [key, n] of count) if (n > bn) { bn = n; best = key; } // most frequent pair; ties go to the first one seen
      if (best === null) break;
      const a = Math.floor(best / 4096), b = best % 4096;
      ids = merge(ids, a, b, id); rules.push([a, b, bn]); vocab.push([...vocab[a], ...vocab[b]]);
    }
    return { rules, vocab };
  }
  const cache = {}; const model = k => cache[k] || (cache[k] = train(CORPUS[k]));
  function encode(text, m, n) { let ids = [...enc.encode(text)]; for (let i = 0; i < n; i++) ids = merge(ids, m.rules[i][0], m.rules[i][1], 256 + i); return ids; }
  function show(bytes) { try { return dec.decode(new Uint8Array(bytes)).replace(/ /g, '\u00b7'); } catch { return bytes.map(b => b.toString(16).toUpperCase().padStart(2, '0')).join(' '); } }

  let src = 'en';
  const input = h('input', { type: 'text', 'aria-label': 'Text to split into tokens', style: { width: '100%' }, maxlength: '200' }); input.value = SAMPLE.en;
  const merges = ui.slider({ label: 'Merges learned (vocabulary size)', min: 0, max: MAXM, step: 1, value: 40, format: v => v + ' merges, ' + (256 + v) + ' tokens', onInput: draw });
  const trainOn = ui.choice('Training text', [['en', 'English only'], ['mix', 'English, Hinglish and Hindi']], 'en', v => { src = v; draw(); });
  const fill = h('div', { class: 'row', role: 'group', 'aria-label': 'Load a sample sentence' }, [['en', 'English sample'], ['hg', 'Hinglish sample'], ['hi', 'Hindi sample']].map(([k, l]) => ui.button(l, () => { input.value = SAMPLE[k]; draw(); })));
  const stats = h('div', { class: 'cols' }), toks = h('p', { class: 'screen', 'aria-live': 'polite', style: { lineHeight: '2.1', overflowWrap: 'anywhere' } }), bars = h('div'), learned = h('ul', { class: 'log' }), end = h('div');
  input.addEventListener('input', draw);

  function draw() {
    const m = model(src), n = Math.min(merges.value, m.rules.length), text = input.value;
    const ids = encode(text, m, n), bytes = enc.encode(text).length;
    stats.replaceChildren(ui.stat('UTF-8 bytes typed', String(bytes)), ui.stat('tokens', String(ids.length)), ui.stat('bytes per token', ids.length ? (bytes / ids.length).toFixed(2) : '0'));
    toks.replaceChildren(...(ids.length ? ids.slice(0, 160).map(i => [h('span', { class: 'pill ' + (i >= 256 ? 'is-ok' : '') }, show(m.vocab[i])), ' ']) : ['Type something above.']).flat());
    const c = { en: encode(SAMPLE.en, m, n).length, hg: encode(SAMPLE.hg, m, n).length, hi: encode(SAMPLE.hi, m, n).length }, big = Math.max(c.en, c.hg, c.hi, 1);
    bars.replaceChildren(h('p', {}, h('b', {}, 'The same question in three forms, with this vocabulary:')),
      ui.bar('English', c.en / big, c.en + ' tok'), ui.bar('Hinglish', c.hg / big, c.hg + ' tok', 'msg'), ui.bar('Hindi', c.hi / big, c.hi + ' tok', 'info'));
    const from = Math.max(0, n - 6);
    learned.replaceChildren(...(n ? m.rules.slice(from, n).map((r, j) => h('li', {}, 'Merge ' + (from + j + 1) + ': ', h('code', {}, show(m.vocab[r[0]])), ' + ', h('code', {}, show(m.vocab[r[1]])), ' becomes ', h('code', {}, show(m.vocab[256 + from + j])), ' (seen ' + r[2] + ' times)')).reverse() : [h('li', {}, 'No merges yet. Every byte is its own token.')]));
    const x = (a, b) => (a / b).toFixed(1);
    let v;
    if (n === 0) v = ['info', 'With no merges, one token is one byte. English and Hinglish letters take 1 byte each. Devanagari letters take 3 bytes each, so the Hindi sentence starts at ' + c.hi + ' tokens against ' + c.en + ' for English. Now move the slider and watch pairs join.'];
    else if (src === 'en') v = ['msg', 'This vocabulary was learned from English only. The same question costs ' + c.en + ' tokens in English, ' + c.hg + ' in Hinglish (' + x(c.hg, c.en) + ' times) and ' + c.hi + ' in Hindi (' + x(c.hi, c.en) + ' times). More merges keep helping English until the repeated pairs run out. They help Hinglish a little, through shared letters, and Hindi not at all. Switch the training text to see why.'];
    else v = ['ok', 'Now the training text contains all three, and the costs are ' + c.en + ', ' + c.hg + ' and ' + c.hi + ' tokens (Hinglish ' + x(c.hg, c.en) + ' times English, Hindi ' + x(c.hi, c.en) + ' times). The merges are a shared budget: every one spent on Hindi is one not spent on English. A language is cheap only if the tokenizer saw plenty of it.'];
    if (n < merges.value) v[1] += ' (This tiny training text ran out of repeated pairs after ' + n + ' merges.)';
    end.replaceChildren(ui.verdict(v[0], v[1]));
  }
  root.append(h('label', { class: 'field' }, h('span', {}, 'Type any text'), input), fill, h('p', {}, h('b', {}, 'Learn the vocabulary from')), trainOn.el, merges.el, stats,
    h('p', { style: { margin: '1rem 0 .3rem' } }, h('b', {}, 'Your text as tokens'), ' ', h('small', {}, '(shaded = made by a merge, plain = a single byte, \u00b7 = a space, two-digit codes = a byte that is only part of a letter)')), toks,
    h('div', { class: 'cols', style: { marginTop: '1rem' } }, h('div', {}, bars), h('div', {}, h('p', {}, h('b', {}, 'Most recent merges')), learned)), end,
    h('p', {}, h('small', {}, 'Real byte-pair encoding, run in your browser on about 450 to 700 characters of invented training text. Production tokenizers run the same loop on a huge sample of text, often learn 100,000 or more merges, and usually split text into words first. The sample questions share phrases with the training text on purpose, so the savings here are larger than on fresh text.')));
  draw();
});
