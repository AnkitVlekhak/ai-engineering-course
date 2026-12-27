/* Lab 1: chunk size and overlap. Really cuts an invented leaflet, then really searches the pieces with BM25. */
Course.lab('rag-chunks', (root, ui) => {
  const { h } = ui;
  const LEAFLET = [
    ['Slow Feed Sticks', 'How to use them', 'Push one stick into damp soil near the stem. Stop after 8 weeks. Then take a break of 2 weeks before you start again.'],
    ['Slow Feed Sticks', 'Before you start', 'Ask our garden team first if you grow orchids, cacti or seedlings in small pots. This leaflet cannot check your plants for you.'],
    ['Slow Feed Sticks', 'Storage', 'Keep the box dry and below 25 degrees.'],
    ['Weed Stop 14', 'How to use it', 'Spray it on dry leaves in the morning. Do not spray it near grass or ponds, because it harms every plant it touches.'],
    ['Weed Stop 14', 'Before you start', 'Test a small corner first and look at it the next day. Not every brown patch on a path is a weed.'],
    ['Weed Stop 14', 'Storage', 'Keep it locked away from children. The acid in it can burn eyes.'],
  ];
  const QS = [
    ['How long can I use Slow Feed Sticks?', 'Slow Feed Sticks', 'Stop after 8 weeks. Then take a break of 2 weeks'],
    ['Who should ask the garden team before using Slow Feed Sticks?', 'Slow Feed Sticks', 'Ask our garden team first if you grow orchids, cacti or seedlings in small pots.'],
    ['Can I spray Weed Stop near grass?', 'Weed Stop 14', 'Do not spray it near grass or ponds'],
    ['Where do I keep Weed Stop?', 'Weed Stop 14', 'Keep it locked away from children.'],
  ];
  const STOP = new Set('a an and are be before can do for how i if in is it my of on or the to what when where who with you your should'.split(' '));
  const terms = s => (s.toLowerCase().match(/[a-z0-9]+/g) || []).filter(w => !STOP.has(w));
  const words = []; // every word, with its section number and sentence id
  LEAFLET.forEach(([p, head, text], s) => {
    const title = (s === 0 || LEAFLET[s - 1][0] !== p) ? `${p}. ${head}.` : `${head}.`;
    [title, ...text.split(/(?<=\.)\s+/)].forEach((sen, k) => sen.split(' ').forEach(w => words.push({ w, s, k: `${s}.${k}` })));
  });
  function cut(mode, size, overlap) { // returns [begin, end) word ranges
    const out = [];
    if (mode === 'fixed') {
      const step = Math.max(1, size - overlap);
      for (let i = 0; i < words.length; i += step) { out.push([i, Math.min(words.length, i + size)]); if (i + size >= words.length) break; }
      return out;
    }
    const sen = [];
    words.forEach((w, i) => { const l = sen[sen.length - 1]; if (l && l.k === w.k) l.e = i + 1; else sen.push({ k: w.k, s: w.s, b: i, e: i + 1 }); });
    for (let i = 0; i < sen.length;) {
      let j = i + 1; while (j < sen.length && sen[j].e - sen[i].b <= size && (mode !== 'section' || sen[j].s === sen[i].s)) j++;
      out.push([sen[i].b, sen[j - 1].e]); if (j >= sen.length) break;
      let n = j; if (mode !== 'section' || sen[j].s === sen[j - 1].s) while (n - 1 > i && sen[j - 1].e - sen[n - 1].b <= overlap) n--;
      while (n < j && sen[j].e - sen[n].b > size) n++; // never make a chunk that only repeats old text
      i = n;
    }
    return out;
  }
  const mode = ui.choice('Where to cut', [['fixed', 'Every N words'], ['sent', 'At sentence ends'], ['section', 'At sentences and headings']], 'fixed', draw);
  const size = ui.slider({ label: 'Longest chunk', min: 10, max: 80, step: 5, value: 20, format: v => v + ' words', onInput: draw });
  const over = ui.slider({ label: 'Overlap', min: 0, max: 20, step: 2, value: 0, format: v => v + ' words', onInput: draw });
  const title = ui.toggle('Copy the product name and heading into every chunk', false, draw);
  const tests = h('ul', { class: 'log', style: { maxHeight: 'none' } }), stats = h('div', { class: 'cols', style: { gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,13rem),1fr))' } }), end = h('div'), pieces = h('ol', { class: 'log', style: { maxHeight: '24rem' }, tabindex: '0', 'aria-label': 'All chunks' });
  function draw() {
    const ov = Math.min(over.value, size.value - 5);
    let last = 0;
    const cs = cut(mode.value, size.value, ov).map(([b, e]) => {
      const L = LEAFLET[words[b].s], text = words.slice(b, e).map(o => o.w).join(' ');
      const c = { rep: words.slice(b, Math.max(b, last)).map(o => o.w).join(' '), fresh: words.slice(Math.max(b, last), e).map(o => o.w).join(' '), text, head: title.checked ? `${L[0]} / ${L[1]}: ` : '' };
      last = e; c.full = c.head + text; return c;
    });
    const T = cs.map(c => terms(c.full)), N = T.length, avg = T.reduce((s, t) => s + t.length, 0) / N;
    const res = QS.map(([q, product, ev]) => {
      const sc = T.map(t => [...new Set(terms(q))].reduce((s, w) => { const f = t.filter(x => x === w).length, d = T.filter(x => x.includes(w)).length; return s + (f ? Math.log(1 + (N - d + .5) / (d + .5)) * f * 2.2 / (f + 1.2 * (.25 + .75 * t.length / avg)) : 0); }, 0));
      const top = sc.map((x, i) => i).filter(i => sc[i] > 0).sort((a, b) => sc[b] - sc[a] || a - b).slice(0, 2);
      const hit = top.filter(i => cs[i].text.includes(ev));
      const cost = top.reduce((s, i) => s + cs[i].full.split(' ').length, 0);
      const r = !cs.some(c => c.text.includes(ev)) ? ['bad', 'Cut apart', 'No single chunk holds the whole answer.'] : !hit.length ? ['bad', 'Not found', 'A whole chunk exists, but it is not in the top 2.'] : hit.some(i => cs[i].full.includes(product)) ? ['ok', 'Good', `Chunk ${hit[0] + 1} has the whole answer and names the product.`] : ['msg', 'Unclear', `Chunk ${hit[0] + 1} has the answer, but does not say which product it is about.`];
      return { q, r, cost };
    });
    tests.replaceChildren(...res.map(x => h('li', {}, h('span', { class: 'pill is-' + x.r[0] }, x.r[1]), ' ', h('b', {}, x.q), h('br'), x.r[2])));
    const good = res.filter(x => x.r[0] === 'ok').length, n = k => res.filter(x => x.r[1] === k).length;
    const stored = cs.reduce((s, c) => s + c.full.split(' ').length, 0), sent = Math.round(res.reduce((s, x) => s + x.cost, 0) / res.length);
    stats.replaceChildren(ui.stat('questions answered well', `${good} of 4`), ui.stat(`chunks, ${stored} words stored (leaflet: ${words.length})`, N), ui.stat('words sent to the model per question', sent));
    pieces.replaceChildren(...cs.map((c, i) => h('li', {}, h('b', {}, `${i + 1}. `), c.head && h('span', { class: 'is-info' }, c.head), c.rep && h('span', { class: 'is-msg' }, c.rep + ' '), c.fresh)));
    const say = good === 4 && sent > 90 ? ['msg', `All four work, but you send about ${sent} words each time, and the whole leaflet has only ${words.length}. On a real library, big chunks fill the prompt with text nobody asked about. Try smaller chunks.`]
      : good === 4 ? ['ok', `All four work, with about ${sent} words per question. ${mode.value === 'fixed' ? 'But look at the chunks: many still begin or end in the middle of a sentence. These four answers survived by luck, and a fifth may not.' : 'Each chunk that answers is whole and names its product.'}`]
      : n('Cut apart') ? ['bad', `${n('Cut apart')} answer${n('Cut apart') > 1 ? 's were' : ' was'} cut apart. No search method can return a sentence that no longer exists in one piece. ${mode.value === 'fixed' ? 'Try cutting at sentence ends, or add overlap.' : 'The lost answer needs two sentences together, so add overlap or allow longer chunks.'}`]
      : n('Unclear') ? ['msg', 'The answers survived, but some chunks say "it" and never name the product. The model may attach the advice to the wrong one. Copy the name into every chunk.']
      : ['bad', `The answers are whole, but the search ranks other chunks higher. ${title.checked ? 'Every chunk about a product now carries the same name, so the name cannot choose between them, and word matching prefers another chunk. Try cutting at sentences and headings. In a real system, meaning search or a reranker can also help.' : 'The right chunk may lack the words in the question. Copy the name into every chunk.'}`];
    end.replaceChildren(ui.verdict(say[0], say[1]));
  }
  root.append(h('p', {}, h('b', {}, 'Where to cut')), mode.el, h('div', { class: 'cols' }, size.el, over.el), h('div', { class: 'row' }, title.el), stats, end, h('h4', {}, 'Four test questions, top 2 chunks each'), tests,
    h('h4', {}, 'The chunks'), h('p', {}, 'Yellow text is repeated from the chunk before. Blue text is the copied name.'), pieces,
    h('p', {}, h('small', {}, 'The leaflet is invented. The search is real BM25 over these chunks. Simplified: sizes are in words, while real systems count tokens.')));
  draw();
});

/* Lab 2: live search bench. BM25, concept cosine and the blends are all computed here from the 15 entries below. */
Course.lab('rag-bench', (root, ui) => {
  const { h } = ui;
  const DOCS = [
    ['Night Watch Slug Traps', 'Catch slugs and snails that eat young leaves. Fill with beer and empty after two nights.'],
    ['Morning Bright Lamp', 'LED strip for people who start seeds with little sun. Hang it above the tray.'],
    ['Steady Grow Pellets', 'Seaweed fertiliser with no bone or blood meal, for pale leaves.'],
    ['Weed Stop 14', 'Acetic acid 14 percent for paths and patios. Test a small corner first.'],
    ['Warm Seedling Mat', 'Heat pad for trays in a cold room. Plug in and set the timer.'],
    ['Clear Rose Spray', 'Soap mix against aphids and mildew. Wet both sides of the leaves.'],
    ['Happy Roots Grit', 'Washed gravel for better drainage. Mix one part with three parts of compost.'],
    ['Terrace Globes', 'Glass, half a litre. Push into the pot and they water it slowly.'],
    ['Calm Bee Mix', 'Wild flower seeds for bees and butterflies. Sow in spring on bare soil.'],
    ['Hand Tool Set Small', 'Trowel, fork and dibber with short ash handles. Fits in a pocket.'],
    ['Hand Tool Set Large', 'Trowel, fork, dibber and saw with long ash handles. Comes with a bag.'],
    ['Easy Ground Cushion', 'Thick foam to kneel on. Wipe clean with a cloth.'],
    ['Green Frost Cover', 'Fleece to lay over beds in winter. Lets rain through.'],
    ['Every Day Gloves Size 9', 'Cotton back with a rubber palm. Wash at 40 degrees.'],
    ['Returns and refunds', 'Send back unopened items within 30 days. We pay the money back in 5 days.'],
  ];
  const CONCEPTS = {
    slugs: 'slug slugs snail snails holes nibbled eaten slime',
    insects: 'aphids aphid greenfly blackfly insects bugs soap',
    hunger: 'hungry feed food fertiliser pale yellow weak',
    animal: 'animal vegan bone blood seaweed',
    water: 'dry dries thirsty water watering wilting holiday litre',
    drainage: 'soggy wet waterlogged drainage gravel grit rot',
    light: 'sun sunlight indoors lamp led bright shade',
    knees: 'knee knees kneel kneeling sore cushion foam',
    weeds: 'weed weeds dandelions moss',
    cold: 'cold frost frosty winter warm heat fleece',
    money: 'returns return refund refunds money back unopened',
  };
  const STOP = new Set('a an and any are at be before can do does for from get have how i in is it me my of on or our so that the there to we what when which who will with you your'.split(' '));
  const FIXED = [ // the questions the boost was tuned on: [question, right entries]
    ['Is the globe in stock?', [7]], ['How big is each pellet?', [2]], ['Compare the two hand tool sets', [9, 10]],
    ['Is there a mix for bees?', [8]], ['Do you sell a rose spray?', [5]], ['Can I send back an opened box?', [14]],
  ];
  const FRESH = [ // questions nobody tuned on
    ['holes in my lettuce', [0]], ['greenfly on my beans', [5]], ['acetic acid 14 percent', [3]], ['my tomatoes look hungry and I want no animal products', [2]],
    ['something for sore knees every day', [11]], ['what is good for soggy soil every day', [6]], ['the pots dry out every day and I am at work, what is good for that', [7]], ['no sunlight in my flat for days', [1]],
  ];
  const MODES = [['bm25', 'Keywords (BM25)'], ['sem', 'Meaning (concepts)'], ['rrf', 'Hybrid, by rank (RRF)'], ['blend', 'Hybrid, by score']];

  function engine(plural) {
    const tok = s => (s.toLowerCase().match(/[a-z0-9]+/g) || []).map(w => plural && w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w);
    const terms = s => tok(s).filter(w => !STOP.has(w));
    const groups = Object.entries(CONCEPTS).map(([k, x]) => [k, new Set(tok(x))]);
    const vec = s => { const t = terms(s); return groups.map(([, g]) => t.filter(w => g.has(w)).length); };
    const T = DOCS.map(d => terms(d.join(' '))), V = DOCS.map(d => vec(d.join(' '))), N = DOCS.length, avg = T.reduce((s, t) => s + t.length, 0) / N;
    const idf = w => { const d = T.filter(t => t.includes(w)).length; return Math.log(1 + (N - d + .5) / (d + .5)); };
    const cos = (a, b) => { const l = Math.hypot(...a) * Math.hypot(...b); return l ? a.reduce((s, x, i) => s + x * b[i], 0) / l : 0; };
    const order = s => s.map((x, i) => i).filter(i => s[i] > 0).sort((a, b) => s[b] - s[a] || a - b);
    const top1 = s => { const m = Math.max(...s); return s.map(x => m > 0 ? x / m : 0); };
    return (q, mode, w, boost) => {
      const qt = [...new Set(terms(q))], qv = vec(q);
      const words = T.map(t => qt.reduce((s, x) => { const f = t.filter(y => y === x).length; return s + (f ? idf(x) * f * 2.2 / (f + 1.2 * (.25 + .75 * t.length / avg)) : 0); }, 0));
      const sense = V.map(v => cos(qv, v));
      let base = mode === 'bm25' ? words : mode === 'sem' ? sense : words.map(() => 0);
      if (mode === 'rrf') [words, sense].forEach(l => order(l).forEach((i, r) => { base[i] += 1 / (60 + r + 1); }));
      if (mode === 'blend') { const a = top1(words), b = top1(sense); base = a.map((x, i) => (1 - w) * x + w * b[i]); } else base = top1(base);
      base = base.map(x => x * 10); // search scores run from 0 to 10
      const names = DOCS.map(d => [...new Set(tok(q))].filter(t => t.length >= 3 && d[0].toLowerCase().includes(t)));
      const total = base.map((x, i) => x + boost * names[i].length);
      return { words, sense, base, names, total, order: order(total), concepts: groups.filter((g, i) => qv[i]).map(g => g[0]) };
    };
  }
  const engines = { false: engine(false), true: engine(true) };
  const recall = (set, ...a) => set.reduce((s, [q, good]) => { const r = engines[plural.checked](q, ...a).order.slice(0, 3); return s + good.filter(x => r.includes(x)).length / good.length; }, 0) / set.length;
  const pct = x => Math.round(x * 100) + '%';

  let gold = FRESH[6][1];
  const box = h('input', { type: 'search', 'aria-label': 'Your search', style: { width: '100%' }, oninput: () => { pick.value = ''; gold = null; draw(); } }); box.value = FRESH[6][0];
  const group = (label, set, k) => h('optgroup', { label }, set.map(([q], i) => h('option', { value: k + i }, q)));
  const EXTRA = ['a pocket size phone with a good battery', 'best running shoes'];
  const pick = h('select', { 'aria-label': 'Test questions', style: { width: '100%' }, onchange: () => {
    const k = pick.value[0], i = +pick.value.slice(1); if (!pick.value) return;
    [box.value, gold] = k === 'n' ? FRESH[i] : k === 't' ? FIXED[i] : [EXTRA[i], []]; draw();
  } }, h('option', { value: '' }, 'My own words'), group('New questions', FRESH, 'n'), group('Questions used for tuning', FIXED, 't'), h('optgroup', { label: 'Nothing here can answer these' }, EXTRA.map((q, i) => h('option', { value: 'x' + i }, q))));
  pick.value = 'n6';
  const mode = ui.choice('Ranking method', MODES, 'bm25', draw);
  const weight = ui.slider({ label: 'Weight on meaning', min: 0, max: 1, step: .1, value: .5, format: v => v.toFixed(1), onInput: draw });
  const boost = ui.slider({ label: 'Hand-made boost per question word inside a name', min: 0, max: 12, step: 1, value: 0, format: v => '+' + v, onInput: draw });
  const plural = ui.toggle('Treat "globes" and "globe" as one word', false, draw);
  const list = h('ol', { class: 'log', style: { maxHeight: 'none' } }), note = h('div'), score = h('tbody'), misses = h('p', { style: { marginTop: '.8rem' } }), end = h('div');

  function draw() {
    weight.el.style.display = mode.value === 'blend' ? '' : 'none';
    const args = [mode.value, weight.value, boost.value], r = engines[plural.checked](box.value, ...args), best = r.total[r.order[0]] || 1;
    list.replaceChildren(...(r.order.length ? r.order.slice(0, 5).map((i, n) => {
      const ok = gold && gold.includes(i), why = [`keywords ${r.words[i].toFixed(2)}`, `meaning ${r.sense[i].toFixed(2)}`];
      if (boost.value && r.names[i].length) why.push(`name boost +${boost.value * r.names[i].length} (${r.names[i].join(', ')})`);
      const b = ui.bar('', r.total[i] / best, r.total[i].toFixed(1), ok ? '' : n < 3 ? 'info' : 'mute'); b.style.gridTemplateColumns = '1fr 3.2rem'; b.firstChild.remove();
      return h('li', { class: ok ? 'is-ok' : '' }, h('b', {}, `${n + 1}. ${DOCS[i][0]}`), ok && ' (right answer)', n === 3 && ' (below the top 3)', b, h('small', {}, why.join(' · ')));
    }) : [h('li', {}, 'No entry scored above zero.')]));
    const pos = gold && gold.length ? gold.map(g => r.order.indexOf(g) + 1) : null, topWords = Math.max(...r.words), topSense = Math.max(...r.sense);
    note.replaceChildren(!gold ? ui.verdict('info', `Concepts found in your words: ${r.concepts.join(', ') || 'none'}. There is no answer key for your own search, so you must judge it yourself.`)
      : !gold.length ? ui.verdict(r.order.length ? 'bad' : 'ok', r.order.length ? `Nothing in this catalogue can help, yet something still comes first. It gets ${r.total[r.order[0]].toFixed(1)} on a scale where 10 is the best search score, because rescaling measures the results only against each other. The raw scores (best keyword ${topWords.toFixed(2)}, best meaning ${topSense.toFixed(2)}) show how thin the evidence is.` : 'Nothing matched, so the app can say "I could not find that" and stop.')
      : ui.verdict(pos.every(p => p && p <= 3) ? 'ok' : 'bad', pos.every(p => p && p <= 3) ? `The right answer is in the top 3 (place ${pos.join(' and ')}).` : pos.some(p => p) ? `The right answer is at place ${pos.map(p => p || 'none').join(' and ')}, below the top 3. The model will never see it.` : 'The right answer scored zero. The model will never see it.'));
    const rows = MODES.map(([m, label]) => ({ m, label, t: recall(FIXED, m, weight.value, boost.value), n: recall(FRESH, m, weight.value, boost.value) }));
    score.replaceChildren(...rows.map(x => h('tr', { class: x.m === mode.value ? 'is-msg' : '' }, h('td', {}, x.m === mode.value ? h('b', {}, x.label) : x.label), h('td', {}, pct(x.t)), h('td', {}, pct(x.n)))));
    const me = rows.find(x => x.m === mode.value), t0 = recall(FIXED, mode.value, weight.value, 0), n0 = recall(FRESH, mode.value, weight.value, 0);
    const miss = FRESH.filter(([q, g]) => !g.every(x => engines[plural.checked](q, ...args).order.slice(0, 3).includes(x))).map(x => `"${x[0]}"`);
    misses.replaceChildren(h('b', {}, 'New questions this setting misses: '), miss.join('; ') || 'none', '.');
    end.replaceChildren(boost.value && me.n < n0 ? ui.verdict('bad', `The trap: with the boost, the tuning questions score ${pct(me.t)} (${pct(t0)} without it). But new questions fell from ${pct(n0)} to ${pct(me.n)}. Common words such as "day" and "every" also sit inside product names, and "and" is hidden inside "Hand". Now those points outweigh the search score.`)
      : boost.value && me.t > t0 ? ui.verdict('msg', `The boost lifted the tuning questions from ${pct(t0)} to ${pct(me.t)} and new questions have not dropped yet. Keep raising it. Then set it to 0 and try the plural switch, which fixes the real cause.`)
      : boost.value ? ui.verdict('info', `This boost gains nothing on either set (${pct(me.t)} and ${pct(me.n)}). A rule that changes no score is a rule to delete.`)
      : me.t === 1 && me.n === 1 ? ui.verdict('ok', 'Every test question finds its answer, with no hand-made boost. Hybrid search covers both exact words and meaning, and the plural switch repaired the cause of the last misses.')
      : mode.value === 'bm25' ? ui.verdict('info', 'Keyword search finds the odd word "acetic" but misses people who describe a problem in their own words. Switch to Meaning and compare.')
      : mode.value === 'sem' ? ui.verdict('info', 'Meaning search handles everyday words but is blind to anything outside its concepts, such as "acetic acid 14 percent". Now try a hybrid.')
      : me.t === 1 ? ui.verdict('info', `The tuning questions are all found, but only ${pct(me.n)} of new answers are. The weight leans too far to one side. Move it nearer the middle.`)
      : ui.verdict('info', `Hybrid finds ${pct(me.n)} of new answers, but ${pct(1 - me.t)} of the tuning set is still missing. Try to repair that with the boost, and watch the "New" column.`));
  }
  root.append(h('div', { class: 'cols' }, h('label', { class: 'field' }, h('span', {}, 'Search'), box), h('label', { class: 'field' }, h('span', {}, 'Or pick a question'), pick)),
    mode.el, h('div', { class: 'cols' }, boost.el, weight.el), h('div', { class: 'row' }, plural.el),
    h('div', { class: 'cols' }, h('div', {}, h('h4', {}, 'Results for this search'), list, note),
      h('div', {}, h('h4', {}, 'recall@3 over all test questions'), h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Method'), h('th', {}, 'Tuning (6)'), h('th', {}, 'New (8)'))), score), misses)), end,
    h('details', {}, h('summary', {}, 'See the 15 entries and the concept lists'), h('ul', {}, DOCS.map(d => h('li', {}, h('b', {}, d[0] + ': '), d[1]))), h('p', {}, 'Each concept is a list of words. A text becomes 11 counts, one per concept, and cosine similarity compares them.'), h('ul', {}, Object.entries(CONCEPTS).map(([k, v]) => h('li', {}, h('b', {}, k + ': '), v)))),
    h('p', {}, h('small', {}, 'All entries and questions are invented. Every score is computed in your browser. Simplified: a real embedding model learns meaning from data instead of using word lists, and 14 questions are far too few for a real decision.')));
  draw();
});
