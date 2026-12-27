/* Lab 1: data leakage. A real bag-of-words logistic regression is trained in the page on invented bike shop messages. */
Course.lab('own-models-leakage', (root, ui) => {
  const { h } = ui;
  const POS = `The helmet arrived cracked and I want my money back
Please refund the bell, it stopped ringing after two days
I was charged twice for one inner tube, send back the extra payment
Cancel the order and return the payment to my card
These gloves are two sizes too small, I would like a refund
I sent the saddle back last week, when do I get my money
The lights never came, so I expect the full amount back
How do I get reimbursed for a pump that does not work
I no longer want the basket, please give me the money instead
You took 40 dollars for shipping that should have been free, pay it back
The lock broke on day one and a replacement is no use to me, refund it
Wrong pedals again, I am done, just return what I paid
Can you credit my card for the returned jersey
I want to undo this purchase and get paid back
The bike was cheaper the next day, can I have the difference back
My deposit for the rental should be given back by now
Refund please, order 5512
The bottle leaks and I do not want another one, only my money
I paid for a tune up that never happened, please reverse the charge
Two weeks and still no parcel, I want to be paid back today
The tyre you sent is used, not new, I want a full refund
Money back guarantee, how do I claim it for the mirror
I returned the shoes on Monday and my bank shows nothing yet
Take the child seat back and refund the card I used
The rain jacket is not waterproof, I would like what I paid returned
You cancelled my booking, so please send the fee back
I was billed for insurance I never chose, please repay it
The colour is nothing like the photo, I want out and my cash back
Part of my order was missing, refund that part please
I changed my mind about the workshop, can I get the ticket price back
The gift card was charged twice, please put the balance back
Stop the subscription and refund this month
The kit has the wrong spokes, I would rather have the money than a swap
Your site took payment but shows no order, give it back please
The frame has a dent, I refuse it and want repayment
I want compensation for the broken stand, the price I paid is enough
The course was cancelled, where is my refund
Please return the 15 dollars you overcharged me
This phone holder is useless, money back please
I sent back three items but only one was refunded`.split('\n');
  const NEG = `What time do you open on Saturday
Do you repair electric bikes
How long does a full service take
Which tyre fits a 28 inch wheel
Can I book a test ride for tomorrow
My chain keeps slipping, what should I check first
Where is my parcel, the tracking page is empty
Do you ship to islands
I need a smaller size, can you swap the gloves
The bell broke, please send me a new one
What is your refund policy before I buy
How many days do I have to return something
I do not want a refund, just the missing screws
Can I pay with cash in the shop
Is the blue helmet back in stock
Please change the delivery address on order 5512
Can I collect my order after six
How do I adjust the saddle height
Which lock is hardest to cut
Do you sell second hand bikes
My brakes squeal when it rains
Is there a discount for students
Can you send me the invoice for order 3301
The app logs me out every time
I forgot my password
How do I change my email address
What pressure should I use for gravel tyres
Do you have a job opening for a mechanic
Can I bring my dog into the shop
Is the group ride on Sunday still happening
What does a tune up cost
Do you take old bikes as part payment
My gears skip on the smallest cog
How do I fit the child seat you sent
Which oil is best for winter
Can you hold a bike for me until Friday
I love the new saddle, thank you
Great service last week, the mechanic was very kind
Do the lights charge by USB
How long does the battery last
Is assembly included with a new bike
Can I add a basket to my order
My order says delivered but I have nothing, can you look for it
The pump came without a hose, please send the hose
Do you offer free shipping over 50 dollars
Can I use two discount codes together
What is the weight limit of the rack
Is this frame aluminium or steel
Do you rent bikes by the day
How do I cancel my newsletter
Can someone call me about a repair
How much is the deposit for a rental
When will the red jersey be available
Can I return the rental bike to another shop
The left pedal fell off, how do I put it back on
Do you accept gift cards online
My card was declined, can I try another one
Is it safe to ride with a worn tyre
How often should I replace the chain
Can you recommend a bike for a tall person
What is the difference between disc and rim brakes
Do you have parking near the shop
I would like to give feedback about your website
Is the workshop on wheel building beginner friendly
Can I move my booking to next week
Do kids need their own ticket for the group ride
My tracking number does not work
What size inner tube do I need
How do I store a bike in winter
Are your helmets certified
Can you engrave a name on the frame
The zip on my bag is stuck, any tips
Do you deliver on weekends
Can I get my old bike painted
Is the shop open on public holidays
How do I reset the bike computer
What tools do I need to change a tyre
My front light flickers on rough roads
Can I swap the pedals for flat ones before you ship
Do you have a loyalty programme
Where can I see my past orders
The assembly guide is missing a page
Is there a guarantee on repairs
Can I order by phone
Which bag fits a folding bike
I need the serial number of my bike for the police
Do you service bikes bought somewhere else
How do I stop my handlebar from turning
Is the grey paint matt or glossy
Can you ship the parts in two parcels
When does the winter sale start
Please tell me the total price with tax
My wheel is bent after a pothole, can it be fixed
How do I bleed hydraulic brakes
Can my friend pick up the bike for me
What is the lead time for a custom frame
Do you stock parts for older models
Is the bike lane outside your shop closed
Can I pay in three instalments
The mudguard rubs on the wheel
How loud is the bell
Which gloves are warmest
Can you check if my payment went through
Do you give a receipt for repairs
I ordered yesterday, can I still add a bottle
What is the range of the electric model
Is the saddle good for long rides
Can I give the basket back to you for a different colour
Does the lock come with two keys
How do I remove a stuck seat post
I want to pay the rest of my deposit today
Is there a size chart for shoes
The battery will not charge below zero, is that normal
Can I watch the mechanic work
Do you have maps of local trails
My order is late, what is the new date
Which spokes fit my wheel
Can you send a photo of the green one
How do I tighten the headset
Do you sell gift boxes for small parts`.split('\n');
  const BASE = [...POS.map(t => [t, 1]), ...NEG.map(t => [t, 0])];
  const EDITS = [t => t, t => 'Hi, ' + t, t => t + ' please', t => 'Hello team. ' + t, t => t + ' Thanks!', t => 'Question: ' + t, t => t + ' (sent again)'];
  const SEEDS = 12;
  const words = t => [...new Set(t.toLowerCase().match(/[a-z0-9]+/g))];
  const shuffle = (a, r) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  function train(rows) { // logistic regression, plain stochastic gradient descent, both classes get equal total weight
    const id = new Map(); const X = rows.map(r => r.w.map(w => { if (!id.has(w)) id.set(w, id.size); return id.get(w); }));
    const W = new Float64Array(id.size); let b = 0; const n1 = rows.filter(r => r.y).length, n0 = rows.length - n1;
    const steps = Math.max(30, Math.round(9000 / rows.length));
    for (let e = 0; e < steps; e++) for (let i = 0; i < rows.length; i++) {
      const x = X[i], s = 1 / Math.sqrt(x.length); let z = b; for (const j of x) z += W[j] * s;
      const g = (rows[i].y - 1 / (1 + Math.exp(-z))) * (rows[i].y ? rows.length / 2 / n1 : rows.length / 2 / n0) * 0.5;
      b += g * 0.2; for (const j of x) W[j] += g * s;
    }
    return r => { let z = b; const s = 1 / Math.sqrt(r.w.length); for (const w of r.w) if (id.has(w)) z += W[id.get(w)] * s; return z >= 0 ? 1 : 0; };
  }
  const balanced = (f, rows) => { const hit = [0, 0], n = [0, 0]; for (const r of rows) { n[r.y]++; if (f(r) === r.y) hit[r.y]++; } return (hit[0] / n[0] + hit[1] / n[1]) / 2; };

  function once(seed, copies, noise, byOriginal) {
    const r = ui.rng(seed * 7919 + 11);
    let labels = BASE.map(b => b[1]); if (noise) labels = shuffle(labels, r);
    const all = BASE.map((b, i) => ({ text: b[0], y: labels[i], id: i }));
    const strat = (list, f) => { const a = [], b = []; for (const y of [0, 1]) { const s = shuffle(list.filter(x => x.y === y), r), k = Math.round(s.length * f); a.push(...s.slice(0, k)); b.push(...s.slice(k)); } return [a, b]; };
    const [future, have] = strat(all, 0.25); // never copied, never used below: stands for messages after launch
    const copy = list => list.flatMap(m => EDITS.slice(0, copies + 1).map(f => { const text = f(m.text); return { ...m, text, w: words(text) }; }));
    let te, tr;
    if (byOriginal) { const [a, b] = strat(have, 0.25); te = copy(a); tr = copy(b); } else [te, tr] = strat(copy(have), 0.25);
    tr = shuffle(tr, r);
    const f = train(tr), known = new Set(tr.map(x => x.id));
    return { test: balanced(f, te), future: balanced(f, future.map(m => ({ ...m, w: words(m.text) }))), twins: te.filter(x => known.has(x.id)).length / te.length, te, tr, f };
  }

  const pct = x => Math.round(x * 100) + '%';
  const copies = ui.slider({ label: 'Light copies made of each message', min: 0, max: 6, value: 4, onInput: later });
  const split = ui.choice('How the test rows are chosen', [['row', 'Shuffle all rows, take 25%'], ['orig', 'Keep all copies of a message together']], 'row', later);
  const noise = ui.toggle('Replace the answers with random ones (nothing left to learn)', false, later);
  const bars = h('div', { 'aria-live': 'polite' }), stats = h('div', { class: 'cols' }), pairs = h('ul', { class: 'log', style: { maxHeight: 'none' } }), end = h('div');
  let timer = 0;
  function later() { clearTimeout(timer); timer = setTimeout(draw, 60); }
  function draw() {
    const runs = Array.from({ length: SEEDS }, (_, s) => once(s + 1, copies.value, noise.checked, split.value === 'orig'));
    const mean = k => runs.reduce((a, r) => a + r[k], 0) / SEEDS;
    const t = mean('test'), f = mean('future'), gap = t - f, tw = mean('twins');
    bars.replaceChildren(ui.bar('Your test says', t, pct(t), gap > 0.06 ? 'bad' : ''), ui.bar('New messages say', f, pct(f), 'info'), ui.bar('Pure guessing', 0.5, '50%', 'mute'));
    stats.replaceChildren(ui.stat('test rows with a copy in the training rows', pct(tw)), ui.stat('points of false confidence', String(Math.max(0, Math.round((t - f) * 100)))));
    const one = runs[0];
    pairs.replaceChildren(...one.te.slice(0, 40).filter((_, i) => i % 12 === 0).slice(0, 3).map(x => {
      let best = null, sc = -1; for (const y of one.tr) { const both = x.w.filter(w => y.w.includes(w)).length, s = both / (x.w.length + y.w.length - both); if (s > sc) { sc = s; best = y; } }
      return h('li', { class: best.id === x.id ? 'is-bad' : '' }, h('b', {}, 'Test: '), x.text, h('br'), h('b', {}, 'Closest training row: '), best.text, ` (${pct(sc)} of the words shared)`);
    }));
    let v;
    if (noise.checked && tw > 0.3) v = ['bad', `The answers are random, so no model can beat 50% on new messages, except by luck. Your test still reports ${pct(t)}. It is measuring memory.`];
    else if (noise.checked) v = ['ok', `The answers are random and your test says ${pct(t)}, close to guessing. This test can tell you when a model has learned nothing. That is what makes it worth having.`];
    else if (gap > 0.06) v = ['bad', `You would report ${pct(t)} and launch at about ${pct(f)}. The model has seen a copy of ${pct(tw)} of the test rows. Nothing crashed and nothing warned you.`];
    else if (split.value === 'orig' && copies.value) v = ['ok', `The copies are still there, but each family sits on one side. Your test says ${pct(t)} and new messages say ${pct(f)}. A lower number that is true beats a high one.`];
    else v = ['msg', `With no copies, both ways of splitting are fair: ${pct(t)} on the test, ${pct(f)} on new messages. Now add copies, or make the answers random.`];
    end.replaceChildren(ui.verdict(v[0], v[1]));
  }
  root.append(copies.el, h('p', {}, h('b', {}, 'How do you choose the test rows?')), split.el, h('div', { class: 'row' }, noise.el), bars, stats, end,
    h('h4', {}, 'Three test rows and their closest training row'), pairs,
    h('p', {}, h('small', {}, `Real training in your browser: word counts and logistic regression, average of ${SEEDS} random splits. The 160 messages are invented. A quarter of them is set aside before copying and plays the part of new messages. The score is balanced accuracy: the average of "refund requests found" and "other messages left alone".`)));
  draw();
});

/* Lab 2: memory and break-even calculator. All arithmetic, no hidden numbers. */
Course.lab('own-models-calculator', (root, ui) => {
  const { h } = ui, NS = 'http://www.w3.org/2000/svg';
  const S = (t, a = {}, text) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (text != null) e.textContent = text; return e; };
  const N = {}; // name -> input
  const num = (key, label, value, min, max, step) => {
    const i = h('input', { type: 'number', min: String(min), max: String(max), step: String(step || 'any'), 'aria-label': label, style: { width: '100%' }, oninput: draw }); i.value = value; N[key] = i;
    return h('label', { class: 'field' }, h('span', {}, label), i);
  };
  const val = k => { const i = N[k], x = parseFloat(i.value); return Number.isFinite(x) ? Math.min(+i.max, Math.max(+i.min, x)) : +i.min; };
  const set = o => { for (const k in o) N[k].value = o[k]; draw(); };
  const money = x => '$' + (x > 0 && x < 10 ? x.toFixed(2) : Math.round(x).toLocaleString('en-US'));
  const gb = x => (x < 100 ? x.toFixed(1) : Math.round(x)) + ' GB', int = x => Math.round(x).toLocaleString('en-US');

  const model = ui.choice('Model shape', [['s', 'Qwen2.5 0.5B'], ['m', 'Qwen3 8B'], ['l', 'Qwen3 32B']], 'm', v => set({ s: { par: 0.494, lay: 24, kvh: 2, hd: 64, tps: 2000 }, m: { par: 8.19, lay: 36, kvh: 8, hd: 128, tps: 300 }, l: { par: 32.76, lay: 64, kvh: 8, hd: 128, tps: 80 } }[v]));
  const bits = ui.choice('Bits per weight', [['16', '16 (original)'], ['8.5', '8.5 (Q8_0)'], ['4.9', '4.9 (Q4_K_M)']], '16', v => set({ bit: v }));
  const grid = (...k) => h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,8.2rem),1fr))', gap: '0 1rem', alignItems: 'end' } }, k);
  const mem = grid( num('par', 'Billions of weights', 8.19, 0.01, 2000), num('bit', 'Bits per weight', 16, 1, 32), num('gpu', 'GPU memory, GB', 24, 1, 2000),
    num('usr', 'Requests at once', 8, 1, 5000, 1), num('ctx', 'Tokens per request, in + out', 8000, 100, 1000000, 100), num('ext', 'Working space, GB', 1.5, 0, 100));
  const adv = h('details', {}, h('summary', {}, 'Model shape for the memory of each request'), grid(num('lay', 'Layers', 36, 1, 500, 1), num('kvh', 'KV heads', 8, 1, 512, 1), num('hd', 'Size of one head', 128, 1, 1024, 1), num('kvb', 'Bits per cached number', 16, 2, 32)));
  const memOut = h('div', { 'aria-live': 'polite' }), monOut = h('div', { 'aria-live': 'polite' });
  const api = ui.choice('API price to compare with', [['low', 'Small API model'], ['mid', 'Medium API model']], 'low', v => set(v === 'low' ? { pi: 0.1, po: 0.5 } : { pi: 1, po: 5 }));
  const mon = grid( num('req', 'Requests per day', 10000, 1, 1e8, 100), num('ti', 'Input tokens per request', 1500, 1, 1e6, 10), num('to', 'Output tokens per request', 300, 1, 1e5, 10),
    num('pi', 'API: $ per million input tokens', 0.1, 0, 1000), num('po', 'API: $ per million output tokens', 0.5, 0, 1000), num('gh', 'One GPU: $ per hour', 0.74, 0, 1000),
    num('tps', 'One GPU: output tokens per second', 300, 1, 1e6, 10), num('pk', 'Busy hour, times the average', 4, 1, 100), num('ops', 'People: $ per month', 500, 0, 1e6, 50));

  function memory() {
    const w = val('par') * val('bit') / 8, per = 2 * val('lay') * val('kvh') * val('hd') * val('kvb') / 8, one = per * val('ctx') / 1e9, u = Math.round(val('usr')), kv = one * u, ext = val('ext'), gpu = val('gpu');
    const tot = w + kv + ext, top = Math.max(tot, gpu), max = Math.floor((gpu - w - ext) / one + 1e-9), fits = tot <= gpu;
    let v;
    if (w + ext > gpu) v = ['bad', `The weights and the working space alone are too big. No setting for users can fix that. Use fewer bits, a smaller model or a bigger GPU.`];
    else if (max < 1) v = ['bad', 'The weights fit, but one single request does not. Shorten the context or use fewer bits.'];
    else if (!fits) v = ['bad', `The model loads and your own test works. It has room for ${max} full request${max === 1 ? '' : 's'} at once, not ${u}. The rest must wait or be recomputed.`];
    else if (kv > w) v = ['msg', `It fits, with room for ${max} full requests. The requests now take more memory than the model itself.`];
    else v = ['ok', `It fits, with room for ${max} full requests at once. Each one can hold ${gb(one)} while it runs.`];
    memOut.replaceChildren(ui.bar('Weights', w / top, gb(w), 'info'), ui.bar('Requests', kv / top, gb(kv), 'msg'), ui.bar('Working space', ext / top, gb(ext), 'mute'), ui.bar('Total', tot / top, gb(tot), fits ? '' : 'bad'), ui.bar('Your GPU', gpu / top, gb(gpu), 'mute'), ui.verdict(v[0], v[1]));
    return w + ext <= gpu && max >= 1;
  }

  function chart(a, G, P, cap, req, be) {
    const W = 460, H = 250, L = 62, B = 208, R = 446, T = 14;
    const xm = Math.max(req * 1.5, be ? be * 1.6 : cap * 2.4), self = x => Math.max(1, Math.ceil(x / cap - 1e-9)) * G + P, ym = Math.max(a * xm, self(xm)) * 1.08 || 1;
    const X = v => L + v / xm * (R - L), Y = v => B - v / ym * (B - T);
    const s = S('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Monthly cost against requests per day. API cost rises in a straight line. Self-hosted cost starts at ${money(G + P)} and rises in steps. ${be ? 'They first cross at ' + int(be) + ' requests per day.' : 'Self-hosting never becomes cheaper.'}`, style: 'display:block;width:100%;max-width:40rem;height:auto' });
    s.append(S('path', { class: 'd-line', d: `M${L} ${T}V${B}H${R}` }));
    for (const f of [0, 0.5, 1]) { s.append(S('text', { class: 'd-small', x: L - 6, y: Y(ym * f / 1.08) + 4, 'text-anchor': 'end' }, money(ym * f / 1.08))); s.append(S('text', { class: 'd-small', x: X(xm * f), y: B + 18, 'text-anchor': f === 1 ? 'end' : f ? 'middle' : 'start' }, int(xm * f))); }
    s.append(S('text', { class: 'd-small', x: (L + R) / 2, y: H - 6, 'text-anchor': 'middle' }, 'Requests per day'));
    s.append(S('path', { class: 'd-line d-dash bad', 'stroke-width': 3, d: `M${X(0)} ${Y(0)}L${X(xm)} ${Y(a * xm)}` }));
    let d = `M${X(0)} ${Y(self(0))}`; const n = Math.ceil(xm / cap); if (n <= 400) for (let i = 1; i <= n; i++) { const x = Math.min(xm, i * cap); d += `H${X(x)}`; if (x < xm) d += `V${Y(self(x + cap / 1e6))}`; } else d += `L${X(xm)} ${Y(self(xm))}`;
    s.append(S('path', { class: 'd-line ok', d }));
    s.append(S('path', { class: 'd-line d-dash', d: `M${X(req)} ${B}V${T}` }), S('text', { class: 'd-small', x: X(req) + 5, y: T + 10 }, 'you'));
    if (be) s.append(S('circle', { cx: X(be), cy: Y(a * be), r: 6, style: 'fill:var(--msg);stroke:var(--ink);stroke-width:2' }));
    return s;
  }

  function cost(fits) {
    const D = 30.4, a = (val('ti') * val('pi') + val('to') * val('po')) / 1e6 * D, G = val('gh') * 24 * D, P = val('ops'), req = val('req'), pk = val('pk');
    const cap = val('tps') * 86400 / val('to') / pk, n = Math.max(1, Math.ceil(req / cap - 1e-9)), A = a * req, self = n * G + P;
    let be = null; if (a > 0) for (let i = 1; i <= 2000; i++) { const v = (i * G + P) / a; if (v <= i * cap) { be = v; break; } }
    const use = req / (n * cap * pk);
    let v;
    if (!fits) v = ['bad', 'These costs mean nothing yet: the model above does not fit on the GPU. Fix the memory first.'];
    else if (self < A) v = ['ok', `At this volume your own GPU is cheaper by ${money(A - self)} a month. Now check quality on your eval set, because the price only matters if the answers are as good.`];
    else if (!be) v = ['bad', `Self-hosting never wins with these numbers. A full GPU handles ${int(cap)} requests a day, which cost ${money(a * cap)} a month on the API. The GPU costs ${money(G)} before you pay any person.`];
    else if (req >= be) v = ['msg', `You just needed GPU number ${n}, and it is nearly empty. The API is cheaper by ${money(self - A)} a month here, although your own GPU already won at ${int(be)} requests a day. Costs rise in steps.`];
    else v = ['msg', `The API is cheaper by ${money(self - A)} a month. Your own GPU starts to win at about ${int(be)} requests a day.`];
    monOut.replaceChildren(h('div', { class: 'cols' }, ui.stat('API, per month', money(A)), ui.stat(`Self-hosted, per month (${n} GPU${n > 1 ? 's' : ''} + people)`, money(self)), ui.stat('of the paid GPU capacity is used, on average', use < 0.01 ? 'under 1%' : Math.round(use * 100) + '%')),
      h('p', { style: { margin: '1rem 0 .3rem' } }, h('b', {}, 'Monthly cost. '), 'Dashed red: API. Solid green steps: your own GPUs. ', be ? 'Dot: first point where your own GPU wins.' : ''), chart(a, G, P, cap, req, be), ui.verdict(v[0], v[1]));
  }
  function draw() { if (!root.isConnected && !memOut.parentNode) return; cost(memory()); }
  root.append(h('h4', { style: { margin: '0 0 .6rem' } }, '1. Does it fit?'), model.el, bits.el, mem, adv, memOut, h('h4', { style: { margin: '2rem 0 .6rem' } }, '2. Does it pay?'), api.el, mon, monOut,
    h('p', { style: { marginTop: '1rem' } }, h('small', {}, 'API prices are the standard ones of gpt-6-luna (small) and gpt-6.1-terra (medium) in December 2026. The speed that each model button fills in, the busy hour and the cost of people are assumptions, so put in your own. Simplified: GB means a billion bytes. Every request is counted at its full length. Speed is your input: measure it, because it depends on model, bits, GPU and traffic. The time to read input tokens is not counted, which flatters the GPU. GPUs run all day, every day, and there is no spare one.')));
  cost(memory());
});
