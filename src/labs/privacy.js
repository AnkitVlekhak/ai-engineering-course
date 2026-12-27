/* Lab 1: where one message ends up. Every box is computed from the switches; nothing is scripted. */
Course.lab('privacy-map', (root, ui) => {
  const { h } = ui;
  const NS = 'http://www.w3.org/2000/svg';
  const s = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; };

  const RAW = 'I am Meera Nair, phone 98765 43210. I have asthma.';
  /* A local pattern finds the phone. It has no way to know that two capitalised words are a name. */
  const localRedact = t => t.replace(/\b[6-9]\d{4} ?\d{5}\b/g, '[PHONE]');
  /* A small name-finding model on your own machine, also modelled as always finding the name. */
  const localNer = t => localRedact(t).replace(/Meera Nair/g, '[NAME]');
  const kindOf = t => /Meera/.test(t) && /98765/.test(t) ? 'raw' : /Meera/.test(t) ? 'name' : 'red';

  /* id, name, inside or outside, x, y, width */
  const PLACES = [
    ['translate', 'Translation service', 'out', 540, 34, 220],
    ['model', 'Model provider', 'out', 540, 108, 220],
    ['trace', 'Trace vendor', 'out', 540, 182, 220],
    ['log', 'App log', 'in', 20, 316, 130],
    ['cache', 'Answer cache', 'in', 172, 316, 130],
    ['vec', 'Vector index', 'in', 324, 316, 130],
    ['db', 'Database', 'in', 476, 316, 130],
    ['backup', 'Backups', 'in', 628, 316, 130],
  ];
  const LOOK = {
    raw: ['d-bad', 'full text', 'bad'], name: ['d-msg', 'name inside', 'msg'], red: ['d-info', 'redacted text', 'info'],
    meta: ['d-ok', 'metadata only', 'ok'], none: ['', 'nothing', ''], gone: ['', 'deleted', ''], expired: ['', 'expired', ''],
  };

  const red = ui.choice('Redaction', [['none', 'No redaction'], ['late', 'After the outside translation'], ['local', 'First, with local patterns'], ['ner', 'First, with local patterns and a local name model']], 'late', draw);
  const logm = ui.choice('App log', [['full', 'Logs the request text'], ['safe', 'Logs redacted text'], ['meta', 'Logs metadata only']], 'full', draw);
  const scope = ui.choice('Delete covers', [['db', 'Database rows only'], ['reg', 'Every store on a list'], ['all', 'The list, plus logs and traces']], 'db', draw);
  const moment = ui.choice('Moment', [['sent', 'Next morning'], ['deleted', 'Account just deleted'], ['later', '35 days after deletion']], 'sent', draw);
  const consent = ui.toggle('The user gave consent for health data', true, draw);
  const enforce = ui.toggle('The server checks consent before it does anything', true, draw);
  const trace = ui.toggle('Tracing to an outside vendor is on', true, draw);
  const memory = ui.toggle('Answers are cached and chats are indexed for memory', true, draw);

  function compute() {
    const st = {}; PLACES.forEach(p => { st[p[0]] = { kind: 'none', text: '', why: '' }; });
    const put = (id, text, why) => { st[id] = { kind: kindOf(text), text, why }; };
    if (!consent.checked && enforce.checked) {
      st.log = { kind: 'meta', text: 'user=7f3a event=consent_required', why: 'The refusal is recorded. The message is not.' };
      return st;
    }
    const safe = red.value === 'none' ? RAW : red.value === 'local' ? localRedact(RAW) : localNer(RAW);
    const early = red.value === 'local' || red.value === 'ner';
    put('translate', early ? safe : RAW, early ? 'It receives what was left after redaction.' : 'It is called before any redaction, so it reads everything.');
    put('model', safe, red.value === 'none' ? 'Nothing was removed before sending.' : 'It receives what was left after redaction.');
    if (trace.checked) put('trace', RAW, 'A trace records the input of every step, including the step before redaction.');
    if (logm.value === 'full') put('log', RAW, 'The request body was logged when it arrived, before redaction.');
    else if (logm.value === 'safe') put('log', safe, 'Logged after redaction.');
    else st.log = { kind: 'meta', text: 'user=7f3a chars=50 ms=840', why: 'Enough to debug speed and errors. No words.' };
    put('db', safe, 'The chat history, stored with the user id.');
    put('backup', safe, 'Last night\u2019s copy of the database.');
    if (memory.checked) { put('cache', safe, 'Saved so a repeated question is answered faster.'); put('vec', safe, 'Stored with its embedding so later chats can find it.'); }

    const end = (id, kind, why) => { if (st[id].text && st[id].kind !== 'meta') st[id] = { kind, text: '', why }; };
    if (moment.value !== 'sent') {
      end('db', 'gone', 'Deleted with the account.');
      if (scope.value !== 'db') { end('cache', 'gone', 'On the delete list.'); end('vec', 'gone', 'On the delete list.'); }
      if (scope.value === 'all') { end('log', 'gone', 'Lines for this user were removed.'); end('trace', 'gone', 'Deleted through the vendor\u2019s API.'); }
    }
    if (moment.value === 'later') {
      end('backup', 'expired', 'Backups older than 30 days are destroyed.');
      end('translate', 'expired', 'The vendor keeps data for at most 30 days.');
      end('model', 'expired', 'The vendor keeps data for at most 30 days.');
      end('cache', 'expired', 'Cache entries expire after 7 days.');
    }
    return st;
  }

  const svg = s('svg', { viewBox: '0 0 780 398', role: 'img' });
  const mapWrap = h('div', { style: { overflowX: 'auto' } }, svg);
  svg.style.minWidth = '620px'; svg.style.width = '100%'; svg.style.height = 'auto'; svg.style.display = 'block';
  const stats = h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(11rem,1fr))', gap: '.8rem', marginTop: '1rem' } });
  const list = h('ul', { class: 'log', 'aria-live': 'polite', style: { maxHeight: 'none' } });
  const out = h('div');

  function draw() {
    const st = compute();
    svg.replaceChildren();
    svg.append(s('text', { x: 540, y: 20, class: 'd-small' }, 'Outside your company'), s('text', { x: 20, y: 390, class: 'd-small' }, 'Inside your own systems'));
    svg.append(s('rect', { x: 20, y: 150, width: 110, height: 60, class: 'd-box d-msg' }), s('text', { x: 75, y: 176, class: 'd-title d-mid' }, 'User'), s('text', { x: 75, y: 196, class: 'd-small d-mid' }, 'types a message'));
    const blocked = !consent.checked && enforce.checked;
    svg.append(s('path', { class: 'd-line', d: 'M130 180H216', 'marker-end': 'url(#arrow)' }));
    svg.append(s('rect', { x: 220, y: 150, width: 160, height: 60, class: 'd-box' }), s('text', { x: 300, y: 176, class: 'd-title d-mid' }, 'Your server'), s('text', { x: 300, y: 196, class: 'd-small d-mid' }, blocked ? 'refuses: no consent' : 'handles the request'));
    for (const [id, name, side, x, y, w] of PLACES) {
      const k = st[id].kind, [cls, label, tone] = LOOK[k], live = k !== 'none' && k !== 'gone' && k !== 'expired';
      let d;
      if (side === 'out') d = `M380 ${166 + (y - 34) / 74 * 14}L${x - 4} ${y + 28}`;
      else if (id === 'backup') d = 'M606 344H624';
      else d = `M${250 + (x - 20) / 152 * 30} 210L${x + 65} 312`;
      const line = s('path', { class: 'd-line' + (live ? (tone && tone !== 'info' ? ' ' + tone : '') : ' d-dash'), d });
      if (live) line.setAttribute('marker-end', 'url(#arrow)'); else line.style.opacity = '.35';
      svg.append(line, s('rect', { x, y, width: w, height: 56, class: 'd-box ' + cls }), s('text', { x: x + w / 2, y: y + 23, class: 'd-title d-mid' }, name), s('text', { x: x + w / 2, y: y + 43, class: 'd-small d-mid' }, label));
    }
    const holding = PLACES.filter(p => ['raw', 'name', 'red'].includes(st[p[0]].kind));
    const named = holding.filter(p => st[p[0]].kind !== 'red');
    const outside = holding.filter(p => p[2] === 'out');
    const rawOut = outside.filter(p => st[p[0]].kind === 'raw');
    svg.setAttribute('aria-label', 'Map of where the message is stored. ' + PLACES.map(p => p[1] + ': ' + LOOK[st[p[0]].kind][1]).join('. ') + '.');
    stats.replaceChildren(ui.stat('places holding the words', String(holding.length)), ui.stat('of these, with the name inside', String(named.length)), ui.stat('of these, outside your company', String(outside.length)), ui.stat('full-text copies outside', String(rawOut.length)));

    list.replaceChildren(...PLACES.filter(p => st[p[0]].kind !== 'none').map(p => {
      const v = st[p[0]], [, label, tone] = LOOK[v.kind];
      return h('li', {}, h('span', { class: 'pill' + (tone ? ' is-' + tone : '') }, p[1] + ': ' + label), ' ', v.text ? h('code', {}, v.text) : null, v.text ? ' ' : null, v.why);
    }));
    const empty = PLACES.filter(p => st[p[0]].kind === 'none').map(p => p[1]);
    if (empty.length) list.append(h('li', {}, h('b', {}, 'Never received it: '), empty.join(', ') + '.'));

    const names = a => a.map(p => p[1].toLowerCase()).join(', ');
    let v;
    if (!consent.checked && enforce.checked) v = ['ok', 'The user said no, and the server refused before reading, sending or storing a single word. One log line records the refusal. This is what enforced consent looks like.'];
    else if (!consent.checked) v = ['bad', 'The user said no, and the server used their message anyway, because this path does not check the consent record. ' + (holding.length ? `The words are now in ${holding.length} place${holding.length === 1 ? '' : 's'}: ${names(holding)}.` : 'The copies are gone by now, but they should never have existed.') + ' Turn on the consent check.'];
    else if (moment.value === 'later') v = holding.length
      ? ['bad', `35 days after the user deleted their account, their words are still in: ${names(holding)}. Nothing will ever remove them, because they have no expiry and the delete code does not cover them.`]
      : ['ok', 'Nothing is left anywhere. The delete list covered the stores that never expire, and the vendor copies, cache and backups ran out on their own.'];
    else if (moment.value === 'deleted') {
      const fade = holding.filter(p => ['backup', 'translate', 'model', 'cache'].includes(p[0])), stay = holding.filter(p => !fade.includes(p));
      v = stay.length ? ['bad', `The app says "account deleted". The words remain in ${names(stay)} with no expiry` + (fade.length ? `, and in ${names(fade)} until those copies expire.` : '.') + ' Move the moment forward to see what is still there in 35 days.']
        : fade.length ? ['msg', `Deleted where you can delete. Copies remain in ${names(fade)} until they expire. Your privacy notice should say this honestly, with the number of days.`]
          : ['ok', 'Nothing is left anywhere.'];
    } else if (rawOut.length) {
      const more = red.value === 'late' ? 'The translation service is called before the redaction step, so it still reads everything.' : red.value === 'none' ? 'Nothing removes the name or phone before the model call.' : 'Redaction now runs first, but the trace is taken before that step, so it still carries the full text.';
      v = ['bad', `The full text, name and phone included, left your company for: ${names(rawOut)}. ${more} Outside your company, a contract is the only protection.`];
    } else if (red.value === 'local') v = ['msg', `No full text leaves your company now, and no phone number does. But the name is in ${named.length} places, the model provider among them. A pattern cannot know that two capitalised words are a name. Add a local name model and compare.`];
    else if (named.length) v = ['msg', `No name leaves your company, but your own ${names(named)} still holds it. Anyone who reads that store reads the name.`];
    else v = ['ok', 'No copy carries the name. The health value is still stored with the user id, so it is still personal data and still needs consent, protection and deletion.'];
    out.replaceChildren(ui.verdict(v[0], v[1]));
  }

  const lab = t => h('p', { style: { margin: '0 0 .3rem' } }, h('b', {}, t));
  root.append(
    h('p', {}, 'The user sends: ', h('code', {}, RAW), ' (an invented message). On a phone, swipe the map sideways to see the outside vendors.'),
    h('div', { class: 'cols' },
      h('div', {}, lab('When and how text is redacted'), red.el, lab('What the app log keeps'), logm.el, lab('What "delete my account" removes'), scope.el),
      h('div', {}, h('div', { style: { display: 'grid', gap: '.6rem', marginBottom: '1rem' } }, consent.el, enforce.el, trace.el, memory.el), lab('Look at the system'), moment.el)),
    mapWrap, stats, h('p', { style: { margin: '1rem 0 .3rem' } }, h('b', {}, 'What each place holds right now')), list, out,
    h('p', { style: { color: 'var(--soft)', fontSize: '.94rem', margin: '1rem 0 0' } }, 'Simplified: vendors keep what they receive for 30 days, backups live 30 days, cache entries 7 days, and logs, traces and the vector index have no expiry. The name model always finds the name here. A real one misses some. Your real numbers come from your contracts and settings.'));
  draw();
});

/* Lab 2: one attacker with a valid account walks through letter ids. Results come from the chosen check. */
Course.lab('privacy-idor', (root, ui) => {
  const { h } = ui;
  const OWNERS = ['asha', 'ravi', 'asha', 'kiran', 'ravi', 'kiran'];
  const hex = r => Math.floor(r() * 0xffffffff).toString(16).padStart(8, '0');
  const check = ui.choice('Check', [['none', 'No check'], ['login', 'Logged in?'], ['owner', 'Logged in, and owner in the query']], 'login', draw);
  const account = ui.toggle('The attacker has their own account (they are Ravi)', true, draw);
  const random = ui.toggle('Letter ids are random, not 1, 2, 3', false, draw);
  const leaked = ui.toggle('One of Asha\u2019s random ids leaked (a shared link, a log line, a screenshot)', false, draw);
  const stats = h('div', { class: 'cols' }), out = h('div');
  const body = h('tbody');
  const table = h('div', { class: 'tablewrap' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Attacker asks for'), h('th', {}, 'Really belongs to'), h('th', {}, 'Server answers'))), body));

  function draw() {
    const r1 = ui.rng(7), r2 = ui.rng(99);
    const letters = OWNERS.map((owner, i) => ({ id: random.checked ? hex(r1) : String(i + 1), owner }));
    const tries = random.checked ? Array.from({ length: 8 }, () => hex(r2)) : ['1', '2', '3', '4', '5', '6', '7', '8'];
    if (leaked.checked && random.checked) tries.push(letters[0].id);
    let leaks = 0;
    body.replaceChildren(...tries.map(id => {
      const row = letters.find(x => x.id === id);
      let res, tone = '';
      if (check.value !== 'none' && !account.checked) res = '401 please log in';
      else if (!row) res = '404 not found';
      else if (check.value === 'owner' && row.owner !== 'ravi') res = '404 not found';
      else if (row.owner === 'ravi' && account.checked) { res = '200 their own letter'; tone = 'is-ok'; }
      else { res = '200 someone else\u2019s letter'; tone = 'is-bad'; leaks++; }
      return h('tr', {}, h('td', {}, h('code', { style: { whiteSpace: 'nowrap' } }, '/letters/' + id)), h('td', {}, row ? row.owner : 'nobody'), h('td', {}, h('span', { class: 'pill ' + tone }, res)));
    }));
    stats.replaceChildren(ui.stat('requests sent', String(tries.length)), ui.stat('other people\u2019s letters read', leaks + ' of ' + (account.checked ? 4 : 6)));
    let v;
    if (check.value !== 'none' && !account.checked) v = ['msg', 'A stranger is stopped at the door. Now give the attacker an account: signing up is free.'];
    else if (leaks && random.checked) v = ['bad', 'Random ids stopped the guessing. They did nothing for the one id that leaked. An id is a name for a thing. It is not a key.'];
    else if (leaks && check.value === 'login') v = ['bad', `Every request carried a valid session, so "is this person logged in?" said yes ${tries.length} times. Nobody asked "is this letter theirs?". That missing question is the whole bug.`];
    else if (leaks) v = ['bad', 'With no check at all, anyone who can count can read every letter.'];
    else if (check.value === 'owner') v = ['ok', 'The owner is part of the query, so another person\u2019s row cannot match, whatever id arrives. Note the answer is 404, the same as for an id that does not exist, so the attacker learns nothing.'];
    else v = ['msg', 'No leak in this run, but only because the ids were hard to guess. Turn on the leaked id and look again.'];
    out.replaceChildren(ui.verdict(v[0], v[1]));
  }
  root.append(h('p', {}, 'Six clinic letters exist. Asha, Ravi and Kiran own two each (invented people). An attacker requests one id after another. With an account, the attacker is Ravi.'),
    h('p', { style: { margin: '0 0 .3rem' } }, h('b', {}, 'What the server checks')), check.el,
    h('div', { style: { display: 'grid', gap: '.6rem', marginBottom: '1rem' } }, account.el, random.el, leaked.el), stats, table, out,
    h('p', { style: { color: 'var(--soft)', fontSize: '.94rem', margin: '1rem 0 0' } }, 'Simplified: the guesses for random ids are 8 random 32-bit values. A real attacker can send many more, but there are about 4 billion possible values.'));
  draw();
});
