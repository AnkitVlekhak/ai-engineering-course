/* Lab 1: interview simulator. The feedback comes from fixed rules written by the author, not from a model. */
Course.lab('career-interview', (root, ui) => {
  const { h } = ui;
  const G = (t, why) => ['ok', t, why], W = (t, why) => ['msg', t, why], B = (t, why) => ['bad', t, why];
  /* each option: [label, f => G/W/B(headline, reason)]; f holds the changed fact and the sizing numbers */
  const few = x => x < 0.1 ? 'under 0.1' : x.toFixed(1);
  const host = [
    ['Call a hosted model API', () => G('Holds', 'You start in days and pay per use. Say that you would compare the price and data terms of two providers.')],
    ['Run an open model on our own GPUs', f => f.flight < 20 ? W('Hard to justify', `Calls in progress at peak: ${few(f.flight)}. A GPU server would sit mostly idle, and someone has to run it. A rule about where data may go could change this, so ask.`) : G('Worth costing', `About ${f.flight.toFixed(0)} calls run at once, so a steady load could keep servers busy. Say you would compare total cost, including the people who run them.`)],
    ['Train our own model from scratch', () => B('Interviewer stops you', 'Nothing in the brief needs it. It costs far more than the problem and you still have to prove quality.')],
  ];
  /* once a parser does the job there is no model to host */
  const noModel = host.map(([label, fn], i) => [label, f => !f.changed ? fn(f) : i ? B('Nothing to run', 'One fixed digital layout needs a parser, not a model on your own machines.') : G('Holds, as a backup only', 'The parser needs no model. Call a hosted one only for a file the parser rejects.')]);
  const S = {
    shop: {
      name: 'Shop help bot', perDay: 3000, secs: 4, tokens: [3000, 300],
      brief: 'An online shop wants a chat assistant. It answers from 400 help articles and can tell a signed-in customer where their order is.',
      fact: 'Change the brief: the bot may now also cancel orders',
      d: [
        ['How do answers find the help articles?', [
          ['Keyword and vector search, then answer with a link', () => G('Holds', 'The answer has a source the customer can open, and you can test search on its own.')],
          ['Paste all 400 articles into every prompt', f => W('Costs a lot for little', `400 articles of about 600 tokens is about 240,000 tokens on every call, or about $${Math.round(f.n * 0.24).toLocaleString('en-US')} a day for this part alone at the invented price of $1 per million, before any caching discount.`)],
          ['Fine-tune a model on the articles', () => B('Wrong tool', 'Articles change. A fine-tuned model can state old rules with confidence and cannot show which article it used.')]]],
        ['How is the order looked up?', [
          ['Code uses the signed-in customer id; the model sees only that order', () => G('Holds', 'The model never chooses whose data to read. This is the line an interviewer is waiting for.')],
          ['A tool takes any order id the model supplies', () => B('Data leak', 'A customer types another order number and reads a stranger\'s address. The check must be in code, using the session.')],
          ['The prompt says: only show the customer their own orders', () => B('A request is not a lock', 'Instructions can be ignored or overridden. Permission belongs in the query.')]]],
        ['Who runs the steps?', [
          ['A fixed workflow', f => f.changed ? G('Holds', 'Cancelling is a known path: find, check the rule, ask the customer to confirm, then act once with an idempotency key.') : G('Holds', 'The path is known, so fixed code is cheaper and easier to test.')],
          ['An agent with tools, acting on its own', f => f.changed ? B('Money and orders at risk', 'A wrong or planted instruction can now cancel an order. Irreversible actions need a rule in code and a confirmation.') : W('More than you need', 'It works, but costs more calls and is harder to test. Name what path you cannot draw in advance.')],
          ['No model at all, only a menu of buttons', f => f.changed ? W('Safe but narrow', 'Buttons are a fine way to cancel. The brief still asks for answers to free questions.') : W('Misses the brief', 'Good for the top few questions. Keep it as a fallback, then say what free text adds.')]]],
        ['How do you know it works?', [
          ['A labelled question set run before each release, plus weekly reading of real chats', () => G('Holds', 'Covers both known cases and surprises.')],
          ['Thumbs up and thumbs down from customers', () => W('Useful, not enough', 'Few people vote, and nothing is tested before release.')],
          ['The team tries a few questions before launch', () => B('No evidence', 'You cannot say what got worse after the next change.')]]],
        ['Where does the model run?', host]],
    },
    invoice: {
      name: 'Invoice reader', perDay: 700, secs: 8, tokens: [2500, 500],
      brief: 'A company types 20,000 supplier invoices a month by hand. Read supplier, date, tax and total from scanned PDFs and put them in the accounting system.',
      fact: 'Change the brief: every file is a digital PDF from one supplier, always the same layout',
      d: [
        ['How do you read a page?', [
          ['Use the PDF text layer when present, otherwise OCR or a vision model', f => f.changed ? W('More than you need', 'With one fixed digital layout, a small parser does the job and is exact every time.') : G('Holds', 'Exact text is used where it exists, and models only where pixels are all you have.')],
          ['Send every page as an image to a vision model', f => f.changed ? B('Adds errors you did not need', 'The exact characters are already in the file. Reading pixels can only do worse and costs more.') : W('Simple, but pays twice', 'It works on many pages. Digital text would be read from pixels for no gain.')],
          ['Write a parser with fixed rules', f => f.changed ? G('Holds', 'One stable layout is the case where rules beat a model. Add an alarm for when the layout changes.') : B('Breaks on the second supplier', 'Every new layout needs new rules, and scans have no text to parse.')]]],
        ['What happens to the values?', [
          ['Schema, then checks: lines add up, supplier exists, not already paid', () => G('Holds', 'A schema checks shape. Only your own rules check truth.')],
          ['Accept anything that matches the JSON schema', () => B('Silent errors', 'A total of 1,800 read as 8,100 is a perfectly valid number.')],
          ['Ask the model how confident it is', () => W('Weak signal', 'Self-reported confidence is not measured. Check it against labelled pages before trusting it.')]]],
        ['Who reviews?', [
          ['A person sees every failed check and a random sample of passes', () => G('Holds', 'The sample is how you find errors your checks cannot see.')],
          ['Nobody, once accuracy looks good', () => B('Money leaves on a wrong number', 'Nothing tells you when a new supplier or scanner breaks it.')],
          ['A person checks every field of every invoice', () => W('Safe, little saved', 'A fair first week. Then say what evidence would let you check less.')]]],
        ['How do invoices flow?', [
          ['A queue: each file processed once, with status saved', () => G('Holds', 'A crash resumes where it stopped and nothing is entered twice.')],
          ['A live endpoint that streams the answer to the screen', () => W('Solves the wrong problem', 'Nobody is waiting and watching. Batch work needs restarts and retries, not streaming.')],
          ['A script someone runs on their laptop', () => B('No record, no retry', 'Half-finished runs cause double entries.')]]],
        ['Where does the model run?', noModel]],
    },
    pharmacy: {
      name: 'Pharmacy questions', perDay: 8000, secs: 5, tokens: [3000, 250],
      brief: 'A pharmacy app wants a chat that answers questions about medicines from approved leaflets. Users are the public.',
      fact: 'Change the brief: only trained pharmacists will use it, and they check before speaking to anyone',
      d: [
        ['A message says someone has taken too many tablets. What happens?', [
          ['Fixed, reviewed text with emergency numbers, before any model call', f => f.changed ? W('Think again about the user', 'A pharmacist asking about overdose needs the leaflet facts, clearly flagged, not only a helpline. Keep a prominent warning.') : G('Holds', 'The highest-harm path should not depend on a model that can be slow, down or wrong.')],
          ['The model is told in its prompt to handle emergencies', f => f.changed ? W('Untested hope', 'Show the leaflet section and test these cases. A prompt line alone proves nothing.') : B('Interviewer stops you', 'The person may get a long, wrong or no answer. This path needs code and tests.')],
          ['Refuse every question that mentions a dose', f => f.changed ? B('Useless to the user', 'Dosing is what pharmacists look up.') : W('Blunt', 'It blocks normal questions and still does not send an emergency to help.')],
          ['Flag it as urgent and show the leaflet section on overdose', f => f.changed ? G('Holds', 'A trained reader gets the facts at once, from a source they can check. Keep the emergency numbers on the same screen.') : W('Right facts, wrong first step', 'A frightened member of the public needs a number to call before a leaflet to read.')]]],
        ['Where do facts come from?', [
          ['Search approved leaflets, quote the section, say "not found" otherwise', () => G('Holds', 'Every claim can be checked against a source with a version.')],
          ['The model\'s own knowledge, with a disclaimer', () => B('Unsupported health claims', 'A disclaimer does not make an invented dose safe.')],
          ['Search the whole web', () => B('Untrusted text', 'Anyone can publish a page that your assistant then repeats, or obeys.')]]],
        ['How are answers checked?', [
          ['Code checks numbers and units against the quoted source', () => G('Holds', 'Cheap, repeatable and aimed at the costliest error.')],
          ['A second model approves each answer', () => W('One layer only', 'It can miss the same things. Keep code checks first and measure the judge on labelled cases.')],
          ['No check, the leaflets are correct', () => B('The copy can be wrong', 'A correct source does not stop the model changing 5 mg to 50 mg.')]]],
        ['How do you release the first version?', [
          ['A pharmacist-reviewed test set, a gate that fails if not run, a small first rollout', () => G('Holds', 'The person who knows the harm judges the cases.')],
          ['Your own test questions, all passing', () => W('You wrote the exam', 'Fresh cases from others usually find what you did not imagine.')],
          ['Launch to everyone and fix what users report', () => B('Users are the test', 'In health, the first report may come after the harm.')]]],
        ['Where does the model run?', host]],
    },
  };
  /* the weak first answer many people give, so there is feedback before any click */
  const START = { shop: [0, 1, 1, 2, 0], invoice: [1, 1, 1, 1, 0], pharmacy: [1, 0, 1, 1, 0] };
  const picks = JSON.parse(JSON.stringify(START)), changed = {};
  let cur = 'shop';
  const stage = h('div'), top = h('div', { 'aria-live': 'polite' }), end = h('div');
  let perDay, sizeOut, notes;
  const facts = () => {
    const s = S[cur], n = perDay.value * 100, rps = n / 86400 * 5;
    return { n, rps, flight: rps * s.secs, cost: n * (s.tokens[0] + s.tokens[1] * 5) / 1e6, changed: !!changed[cur] };
  };
  function judge() {
    const s = S[cur], f = facts(), count = { ok: 0, msg: 0, bad: 0 };
    let first = null;
    s.d.forEach(([q, opts], i) => {
      const [tone, head, why] = opts[picks[cur][i]][1](f); count[tone]++;
      if (tone === 'bad' && !first) first = q;
      notes[i].replaceChildren(ui.verdict(tone, h('b', {}, head + '. '), why));
    });
    sizeOut.textContent = `${f.n.toLocaleString('en-US')} requests a day: peak ${f.rps.toFixed(2)} a second (5 times the average), ${few(f.flight)} model calls in progress, ${f.cost < 1 ? 'under $1' : 'about $' + Math.round(f.cost).toLocaleString('en-US')} a day at invented prices ($1 in, $5 out per million tokens).`;
    const sum = `${count.ok} hold, ${count.msg} weak, ${count.bad} serious.`;
    top.replaceChildren(ui.verdict(count.bad ? 'bad' : count.msg ? 'msg' : 'ok', sum + (count.bad ? ' A serious problem outweighs any number of good boxes.' : count.msg ? ' Defensible, if you say the trade-off aloud.' : f.changed ? ' Your design fits the changed brief.' : ' Now change the brief and check again.')));
    end.replaceChildren(ui.verdict(count.bad ? 'bad' : 'info', h('b', {}, count.bad ? 'The interviewer asks next: ' : 'Say this to finish: '), count.bad ? `"Take me through this again: ${first.toLowerCase()} What is the worst thing that can happen?"` : 'what you gave up, what you would measure first, and what you would build next.'));
  }
  /* the strongest answer is written first above, so turn the order on screen */
  const shift = (a, by) => a.map((_, j) => a[(j + by + 1) % a.length]);
  function build() {
    const s = S[cur];
    perDay = ui.slider({ label: 'Requests per day', min: 1, max: Math.max(2000, s.perDay / 10), value: s.perDay / 100, format: v => (v * 100).toLocaleString('en-US'), onInput: judge });
    sizeOut = h('p', { class: 'stat' });
    notes = s.d.map(() => h('div'));
    const rows = s.d.map(([q, opts], i) => {
      const c = ui.choice(q, shift(opts.map((o, j) => [j, o[0]]), i + Object.keys(S).indexOf(cur)), picks[cur][i], v => { picks[cur][i] = v; judge(); });
      return h('div', {}, h('h4', {}, `${i + 1}. ${q}`), c.el, notes[i]);
    });
    stage.replaceChildren(h('p', { class: 'screen' }, h('b', {}, 'Brief: '), s.brief), ui.toggle(s.fact, changed[cur], v => { changed[cur] = v; judge(); }).el, perDay.el, sizeOut, top, ...rows, end);
    judge();
  }
  const tabs = ui.choice('Design prompt', Object.entries(S).map(([k, s]) => [k, s.name]), cur, v => { cur = v; build(); });
  root.append(tabs.el, stage, h('p', {}, h('small', {}, 'Simplified on purpose: a few options per decision and rules written in advance. A real interviewer may accept another answer if you defend it. The answers selected at the start are a common first attempt, not a recommendation.')));
  build();
});

/* Lab 2: self-assessment. priority = weight for your goal x gap to level 3, prerequisites first. */
Course.lab('career-assess', (root, ui) => {
  const { h } = ui;
  const K = [
    ['python-async', 'Async Python and HTTP', [], 'Block the event loop on purpose, detect it with a heartbeat, then fix it.'],
    ['llms', 'How language models work', [], 'Count tokens for the same sentence in two languages and price a day of traffic.'],
    ['model-apis', 'Calling models from code', ['python-async'], 'Write a client that handles a cut-off answer, a refusal and a rate limit, using a fake provider.'],
    ['context', 'Prompts and context', ['llms', 'model-apis'], 'Build a context from a token budget and test what is dropped first.'],
    ['streaming', 'Streaming', ['model-apis'], 'Cut a stream halfway and make the client report it, not show it as complete.'],
    ['embeddings', 'Embeddings and vector search', ['llms'], 'Find two sentences with a high score and opposite meaning.'],
    ['rag', 'RAG and hybrid search', ['embeddings', 'context'], 'Label 30 questions and measure recall before touching any prompt.'],
    ['agents', 'Tools and agents', ['model-apis', 'context'], 'Write a tool loop with step, cost and repeat limits, then try to make it run forever.'],
    ['evals', 'Evals', ['model-apis'], 'Read 50 answers, group the failures and turn them into a gate with ranges.'],
    ['safety', 'Guardrails and safety', ['evals'], 'Write 30 attacks and high-harm messages and record which layer catches each.'],
    ['privacy', 'Privacy and security', ['python-async'], 'Send a marked fake record through your app and find every place it lands.'],
    ['reliability', 'Timeouts, retries, fallbacks', ['model-apis'], 'Use a provider that never answers and prove the backup still runs.'],
    ['scale', 'Speed, scale and cost', ['reliability'], 'Load test with steady arrivals and find which pool fills first.'],
    ['operate', 'CI, deployment, monitoring', ['evals'], 'Make CI fail when an eval is skipped, then roll a change back.'],
    ['own-models', 'Fine-tuning and own models', ['llms', 'evals'], 'Set a baseline with prompting first, then check whether a small fine-tune beats it.'],
    ['multimodal', 'Images, voice, documents', ['model-apis'], 'Extract fields from 20 invented documents and count the silent errors.'],
  ];
  const BY = Object.fromEntries(K.map(k => [k[0], k]));
  const HEAVY = {
    product: ['AI product engineer', 'evals context model-apis rag safety', 'streaming reliability privacy operate'],
    upkeep: ['Look after a live AI app', 'evals reliability operate privacy', 'safety scale python-async context'],
    agents: ['Agents', 'agents evals safety', 'context reliability model-apis'],
    infra: ['Infrastructure', 'reliability scale operate', 'python-async streaming own-models'],
    ml: ['ML depth', 'llms own-models evals', 'embeddings multimodal'],
    safety: ['Safety', 'safety evals privacy', 'agents operate'],
  };
  const LV = ['New to me', 'Read about it', 'Built it once', 'Broke and fixed it'];
  /* an example person, so the result is useful before any change */
  const level = { 'python-async': 2, llms: 2, 'model-apis': 2, context: 2, streaming: 2, embeddings: 2, rag: 2, agents: 1, evals: 1, safety: 0, privacy: 1, reliability: 0, scale: 0, operate: 1, 'own-models': 0, multimodal: 0 };
  let goal = 'product';
  const out = h('div', { 'aria-live': 'polite' });
  const weight = id => HEAVY[goal][1].split(' ').includes(id) ? 3 : HEAVY[goal][2].split(' ').includes(id) ? 2 : 1;
  function rank(level) {
    const own = id => weight(id) * (3 - level[id]);
    const memo = {};
    /* a skill that others are waiting for inherits their urgency */
    const urgent = id => memo[id] || (memo[id] = K.filter(k => k[2].includes(id) && level[k[0]] < 3).reduce((best, k) => {
      const u = urgent(k[0]); return level[id] < 2 && u.p > best.p ? { p: u.p, for: u.for || k[1] } : best;
    }, { p: own(id), for: null }));
    return K.filter(k => level[k[0]] < 3 && k[2].every(p => level[p] >= 2))
      .map(k => ({ k, ...urgent(k[0]), own: own(k[0]) }))
      .sort((a, b) => b.p - a.p || !!b.for - !!a.for || level[a.k[0]] - level[b.k[0]] || K.indexOf(a.k) - K.indexOf(b.k)).slice(0, 3);
  }
  /* fewer than three open now? pretend the open ones are built, and see what they unlock */
  function plan() {
    const top = rank(level), later = { ...level };
    top.forEach(t => { later[t.k[0]] = Math.max(2, level[t.k[0]]); });
    rank(later).filter(t => !top.some(x => x.k === t.k)).slice(0, 3 - top.length).forEach(t => top.push({ ...t, after: true }));
    return top;
  }
  function draw() {
    const top = plan();
    if (!top.length) { out.replaceChildren(ui.verdict('ok', 'You rate every skill at the top level. Test that claim: give one of your evals to someone else and let them try to break your app.')); return; }
    out.replaceChildren(h('h4', {}, (top.length < 3 ? 'What is left, for: ' : 'Your next three, for: ') + HEAVY[goal][0]), h('ol', {}, top.map(({ k, p, own, for: why, after }) => {
      const [id, name, , task] = k;
      return h('li', {}, h('a', { href: '#' + id }, name), `. ${after ? 'After the ones above. ' : ''}${task} `, h('small', {}, `Weight ${weight(id)} × gap ${3 - level[id]} = ${own}${why && p > own ? `, raised to ${p} because ${why} waits for it` : ''}.`));
    })), ui.verdict('info', `Do the first one until you can rate it "${LV[Math.max(2, level[top[0].k[0]] + 1)]}", then change the rating and look again.`));
  }
  const fields = K.map(([id, name]) => {
    const sel = h('select', { 'aria-label': name, onchange: e => { level[id] = +e.target.value; draw(); } }, LV.map((t, i) => h('option', { value: String(i) }, t)));
    sel.value = String(level[id]);
    return h('label', { class: 'field' }, h('span', {}, name), sel);
  });
  const goals = ui.choice('Your goal', Object.entries(HEAVY).map(([k, v]) => [k, v[0]]), goal, v => { goal = v; draw(); });
  const all = v => { K.forEach(([id], i) => { level[id] = v; fields[i].querySelector('select').value = String(v); }); draw(); };
  root.append(h('p', {}, h('b', {}, 'Your goal')), goals.el, out, h('p', {}, h('b', {}, 'Your level in each skill'), ' (example answers are filled in)'), h('div', { class: 'row' }, ui.button('Set all to new', () => all(0))), h('div', { class: 'cols' }, fields), h('p', {}, h('small', {}, 'Simplified on purpose: the weights are the author\'s judgement, and self-ratings are often generous. A skill waits until its base skills are rated "Built it once", or come earlier in your three.')));
  draw();
});
