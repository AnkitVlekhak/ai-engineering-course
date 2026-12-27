/* Course shell. Labs register with Course.lab(name, (root, ui) => {...}). */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const DATA = JSON.parse($('#course-data').textContent);
const errors = []; window.__errors = errors;
addEventListener('error', e => errors.push(String(e.message)));
addEventListener('unhandledrejection', e => errors.push('promise: ' + e.reason));

/* storage (works even if the browser blocks it) */
const KEY = 'ai-eng-course-v1';
let state = { done: {}, quiz: {}, cards: {}, theme: null, steps: {} };
try { state = Object.assign(state, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };

/* ui kit */
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k in el && typeof v !== 'string' && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter(x => x != null && x !== false).map(x => x instanceof Node ? x : String(x)));
  return el;
}
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ui = {
  h, reduced,
  button: (label, onClick, primary) => h('button', { type: 'button', class: primary ? 'primary' : '', onclick: onClick }, label),
  /* slider -> {el, value, set(v)} */
  slider({ label, min, max, step = 1, value, format = String, onInput }) {
    const out = h('output', {}, format(value));
    const inp = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), 'aria-label': label });
    inp.value = value;
    const api = { el: h('label', { class: 'field' }, h('span', {}, label, out), inp), get value() { return +inp.value; }, set(v) { inp.value = v; out.textContent = format(+inp.value); } };
    inp.addEventListener('input', () => { out.textContent = format(+inp.value); onInput && onInput(+inp.value); });
    return api;
  },
  /* checkbox -> {el, checked} */
  toggle(label, checked, onChange) {
    const inp = h('input', { type: 'checkbox' }); inp.checked = !!checked;
    inp.addEventListener('change', () => onChange && onChange(inp.checked));
    return { el: h('label', { class: 'check' }, inp, label), get checked() { return inp.checked; }, set(v) { inp.checked = v; } };
  },
  /* one-of-many buttons -> {el, value} ; options: [[value,label],...] */
  choice(label, options, value, onChange) {
    let cur = value;
    const bs = options.map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(v === cur), onclick: () => { cur = v; bs.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i][0] === v))); onChange && onChange(v); } }, l));
    return { el: h('div', { class: 'row', role: 'group', 'aria-label': label }, bs), get value() { return cur; } };
  },
  /* horizontal bar; tone: '', bad, msg, info, mute */
  bar: (label, frac, text, tone = '') => h('div', { class: 'bar ' + tone }, h('span', {}, label), h('div', {}, h('i', { style: { width: Math.max(0, Math.min(1, frac)) * 100 + '%' } })), h('span', {}, text)),
  stat: (label, value) => h('div', { class: 'stat' }, h('b', {}, value), label),
  verdict: (tone, ...kids) => h('div', { class: 'verdict is-' + tone, role: 'status' }, kids),
  /* repeatable random numbers 0..1 */
  rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; },
  sleep: ms => new Promise(r => setTimeout(r, reduced() ? Math.min(ms, 30) : ms)),
};
const labs = {};
window.Course = { lab: (name, fn) => { labs[name] = fn; }, ui };

/* syntax colours */
const KW = /^(?:def|class|return|if|elif|else|for|while|in|import|from|as|with|async|await|try|except|finally|raise|yield|lambda|pass|break|continue|not|and|or|is|None|True|False|const|let|var|function|new|null|true|false|export|SELECT|FROM|WHERE|INSERT|UPDATE|DELETE|ORDER|BY|LIMIT|JOIN|ON|AND|OR|CREATE|TABLE|INDEX)$/;
function paint(code) {
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const lang = (code.className.match(/lang-(\w+)/) || [])[1] || 'text';
  if (lang === 'text') return;
  const slash = /^(js|javascript|ts|typescript|json)$/.test(lang), sql = lang === 'sql';
  const cm = slash ? '\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/' : sql ? '--[^\\n]*' : '#[^\\n]*';
  const re = new RegExp(`(${cm})|("""[\\s\\S]*?"""|'''[\\s\\S]*?'''|"(?:\\\\.|[^"\\\\\\n])*"|'(?:\\\\.|[^'\\\\\\n])*'|\`(?:\\\\.|[^\`\\\\])*\`)|(\\b\\d[\\d_.]*\\b)|([A-Za-z_]\\w*)(?=(\\s*\\()?)`, 'g');
  let out = '', last = 0; const src = code.textContent;
  for (const m of src.matchAll(re)) {
    out += esc(src.slice(last, m.index)); last = m.index + m[0].length;
    const c = m[1] ? 'c' : m[2] ? 's' : m[3] ? 'n' : KW.test(m[4]) ? 'k' : m[5] ? 'f' : '';
    out += c ? `<span class="${c}">${esc(m[0])}</span>` : esc(m[0]);
  }
  code.innerHTML = out + esc(src.slice(last));
}

/* quiz */
function quiz(items, onDone) {
  const box = h('div'); const res = items.map(() => null);
  const tally = h('p', { role: 'status' });
  items.forEach((it, qi) => {
    const why = h('p', { hidden: true, role: 'status' });
    const name = 'q' + Math.floor(performance.now() * 1000) + '-' + qi;
    const labels = it.options.map((o, i) => h('label', {}, h('input', { type: 'radio', name, onchange: () => pick(i) }), h('span', {}, o)));
    const pick = i => {
      const good = i === it.answer; res[qi] = good;
      labels.forEach((l, j) => { l.classList.toggle('right', j === it.answer); l.classList.toggle('wrong', j === i && !good); $('input', l).disabled = true; });
      why.hidden = false; why.textContent = (good ? 'Correct. ' : 'Not quite. ') + it.why;
      const n = res.filter(x => x !== null).length, r = res.filter(Boolean).length;
      tally.textContent = n === items.length ? `You got ${r} of ${items.length}.` : `${n} of ${items.length} answered.`;
      if (n === items.length) onDone && onDone(r, items.length, res);
    };
    box.append(h('fieldset', { class: 'q' }, h('legend', {}, `${qi + 1}. ${it.q}`), labels, why));
  });
  box.append(tally); return box;
}
const TYPES = { docs: 'Official docs', paper: 'Paper', article: 'Article', video: 'Video', course: 'Course', book: 'Book', tool: 'Tool', repo: 'Code' };
const linkItem = l => h('li', {}, h('a', { href: l.url, target: '_blank', rel: 'noopener' }, l.title), ' ', h('small', {}, `(${TYPES[l.type] || l.type}, ${l.level})`), h('p', {}, l.why));

/* build every chapter */
const order = DATA.chapters.map(c => c.slug);
for (const ch of DATA.chapters) {
  const art = $('#ch-' + ch.slug);
  const heads = $$('h2', art).map((x, i) => { x.id = x.id || `${ch.slug}-s${i + 1}`; return x; });
  art.prepend(h('h1', { tabindex: '-1' }, `${ch.num}. ${ch.title}`), h('p', { class: 'lede' }, ch.promise),
    h('div', { class: 'facts' }, h('span', {}, `About ${ch.minutes} minutes`), h('span', {}, `${ch.quiz.length} quiz questions`), ch.prereqs && ch.prereqs.length ? h('span', {}, 'Read first: ', ch.prereqs.filter(s => order.includes(s)).map((s, i) => [i ? ', ' : '', h('a', { href: '#' + s }, DATA.chapters[order.indexOf(s)].title)])) : null),
    h('div', { class: 'outcomes' }, h('h2', {}, 'After this chapter you can'), h('ul', {}, ch.outcomes.map(o => h('li', {}, o)))),
    h('details', { class: 'toc' }, h('summary', {}, 'In this chapter'), h('ul', {}, heads.map(x => h('li', {}, h('a', { href: `#${ch.slug}/${x.id}` }, x.textContent))))));
  const i = order.indexOf(ch.slug), next = DATA.chapters[i + 1];
  const doneBtn = h('button', { type: 'button', class: 'primary' });
  const paintDone = () => { doneBtn.textContent = state.done[ch.slug] ? 'Completed. Mark as not done' : 'Mark chapter complete'; };
  doneBtn.onclick = () => { state.done[ch.slug] = !state.done[ch.slug]; save(); paintDone(); progress(); }; paintDone();
  art.append(h('h2', { id: ch.slug + '-quiz' }, 'Check yourself'), quiz(ch.quiz, (r, n) => { state.quiz[ch.slug] = [r, n]; save(); }),
    h('h2', { id: ch.slug + '-links' }, 'Go deeper'), h('ul', { class: 'links' }, ch.links.map(linkItem)),
    h('div', { class: 'end' }, doneBtn, next ? h('a', { class: 'btn', href: '#' + next.slug }, `Next: ${next.title}`) : h('a', { class: 'btn', href: '#exam' }, 'Next: Final exam')));
}
$$('pre').forEach(p => {
  const code = $('code', p); if (code) paint(code);
  const w = h('div', { class: 'pre' }); p.replaceWith(w); p.tabIndex = 0;
  const b = h('button', { type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(p.textContent); b.textContent = 'Copied'; } catch { b.textContent = 'Select and copy'; } setTimeout(() => b.textContent = 'Copy', 1500); } }, 'Copy');
  w.append(p, b);
});
$$('article table').forEach(t => { if (!t.closest('.tablewrap')) { const w = h('div', { class: 'tablewrap', tabindex: '0' }); t.replaceWith(w); w.append(t); } });
$$('figure.diagram svg').forEach(s => { if (!s.closest('.scroll')) { const w = h('div', { class: 'scroll', tabindex: '0' }); s.replaceWith(w); w.append(s); } });

/* labs start when their page first opens */
function mount(scope) {
  $$('[data-lab]:not([data-ready])', scope).forEach(el => {
    el.dataset.ready = '1'; const fn = labs[el.dataset.lab];
    el.classList.add('lab');
    const body = h('div', { class: 'lab-body' });
    el.replaceChildren(h('header', {}, h('h3', {}, el.dataset.title || 'Lab'), el.dataset.goal ? h('p', {}, el.dataset.goal) : null), body);
    if (!fn) { errors.push('missing lab ' + el.dataset.lab); body.append('This lab failed to load.'); return; }
    try { fn(body, ui); } catch (e) { errors.push(`lab ${el.dataset.lab}: ${e.message}`); body.append('This lab hit an error: ' + e.message); }
  });
}

/* sidebar */
const nav = $('#nav');
for (const p of DATA.parts) {
  const cs = DATA.chapters.filter(c => c.part === p.id); if (!cs.length) continue;
  nav.append(h('h2', {}, p.title), h('ul', { class: 'line' }, cs.map(c => h('li', {}, h('a', { href: '#' + c.slug, 'data-slug': c.slug }, c.title)))));
}
nav.append(h('h2', {}, 'Practice and reference'), h('ul', { class: 'line' }, [['exam', 'Final exam'], ['cards', 'Flashcards'], ['library', 'All links'], ['glossary', 'Glossary']].map(([s, t]) => h('li', {}, h('a', { href: '#' + s, 'data-slug': s }, t)))));
function progress() {
  const n = order.filter(s => state.done[s]).length;
  $('#meter i').style.width = n / order.length * 100 + '%'; $('#meter-text').textContent = `${n} of ${order.length} chapters complete`;
  $$('#nav a').forEach(a => a.classList.toggle('done', !!state.done[a.dataset.slug]));
}

/* theme */
const setTheme = t => { document.documentElement.dataset.theme = t; $('#theme').textContent = t === 'dark' ? 'Use light theme' : 'Use dark theme'; };
setTheme(state.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
$('#theme').onclick = () => { state.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; save(); setTheme(state.theme); };
$('#menu').onclick = e => { const o = $('#side').classList.toggle('open'); e.currentTarget.setAttribute('aria-expanded', o); };

/* search */
let index;
$('#search').addEventListener('input', e => {
  const q = e.target.value.trim().toLowerCase(), out = $('#results'); out.replaceChildren();
  if (q.length < 2) return;
  index ||= DATA.chapters.flatMap(c => $$('h2,h3,p,li,td,dd', $('#ch-' + c.slug)).filter(x => !x.closest('.lab,.toc,.q')).map(x => { let s = x; while (s && s.tagName !== 'H2') s = s.previousElementSibling || (s.parentElement.tagName === 'ARTICLE' ? null : s.parentElement); return { c, el: x, text: x.textContent.toLowerCase(), sec: s }; }));
  const seen = new Set(), words = q.split(/\s+/);
  const hits = index.filter(r => words.every(w => r.text.includes(w))).sort((a, b) => /^H/.test(b.el.tagName) - /^H/.test(a.el.tagName));
  for (const r of hits) {
    const id = r.sec ? r.sec.id : '', k = r.c.slug + id; if (seen.has(k)) continue; seen.add(k); if (seen.size > 12) break;
    out.append(h('li', {}, h('a', { href: '#' + r.c.slug + (id ? '/' + id : '') }, `${r.c.title}${r.sec ? ': ' + r.sec.textContent : ''}`)));
  }
  if (!seen.size) out.append(h('li', {}, 'No match. Try one shorter word.'));
});

/* exam, cards, library, glossary */
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function exam() {
  const box = $('#exam-box');
  const start = () => {
    const qs = shuffle(DATA.chapters.flatMap(c => shuffle(c.quiz).slice(0, 2).map(q => ({ ...q, c })))).slice(0, 25);
    const out = h('div', { role: 'status' });
    box.replaceChildren(quiz(qs, (r, n, res) => {
      const weak = [...new Set(qs.filter((_, i) => !res[i]).map(q => q.c))];
      out.replaceChildren(h('h2', {}, `Score: ${r} of ${n}`), h('p', {}, r / n >= .8 ? 'Strong result. Build the capstone next.' : 'Review the chapters below, then try a new set of questions.'), h('ul', {}, weak.map(c => h('li', {}, h('a', { href: '#' + c.slug }, c.title)))), ui.button('Try new questions', () => { start(); $('#exam h1').focus(); }, true));
    }), out);
  };
  box.replaceChildren(ui.button('Start 25 questions', start, true));
}
function cards() {
  const all = DATA.chapters.flatMap(c => c.cards.map(k => ({ ...k, id: c.slug + '|' + k.term, c }))), box = $('#cards-box');
  let part = 'all', cur, back;
  const sel = h('select', { 'aria-label': 'Chapter', onchange: e => { part = e.target.value; next(); } }, h('option', { value: 'all' }, 'All chapters'), DATA.chapters.map(c => h('option', { value: c.slug }, c.title)));
  const face = h('button', { type: 'button', class: 'flash', onclick: () => { back = !back; draw(); } }), info = h('p', {});
  const grade = (label, d) => ui.button(label, () => { state.cards[cur.id] = d < 0 ? 0 : (state.cards[cur.id] || 0) + 1; save(); next(); });
  function next() { const pool = all.filter(k => part === 'all' || k.c.slug === part).filter(k => all.length < 2 || !cur || k.id !== cur.id); const low = Math.min(...pool.map(k => state.cards[k.id] || 0)); cur = shuffle(pool.filter(k => (state.cards[k.id] || 0) === low))[0] || all[0]; back = false; draw(); }
  function draw() { face.textContent = back ? cur.def : cur.term; face.classList.toggle('back', back); info.textContent = `${all.filter(k => (state.cards[k.id] || 0) > 0).length} of ${all.length} cards known. From: ${cur.c.title}.`; }
  box.replaceChildren(h('div', { class: 'row' }, sel), face, h('div', { class: 'row', style: { marginTop: '1rem' } }, grade('Show me again', -1), grade('I knew it', 1)), info); if (all.length) next();
}
function library() {
  const box = $('#library-list'); let type = 'all', level = 'all';
  const seen = new Map(); DATA.chapters.forEach(c => c.links.forEach(l => { if (!seen.has(l.url)) seen.set(l.url, { ...l, c }); }));
  const rows = [...seen.values()], out = h('div');
  const draw = () => { const m = rows.filter(l => (type === 'all' || l.type === type) && (level === 'all' || l.level === level)); out.replaceChildren(h('p', { role: 'status' }, `${m.length} links`), ...DATA.chapters.map(c => { const x = m.filter(l => l.c === c); return x.length ? h('section', {}, h('h3', {}, c.title), h('ul', { class: 'links' }, x.map(linkItem))) : ''; })); };
  const s = (label, opts, f) => h('label', { class: 'check' }, label, h('select', { onchange: e => { f(e.target.value); draw(); } }, opts.map(([v, t]) => h('option', { value: v }, t))));
  box.replaceChildren(h('div', { class: 'row' }, s('Type', [['all', 'All types'], ...Object.entries(TYPES)], v => type = v), s('Level', [['all', 'All levels'], ['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced']], v => level = v)), out); draw();
}
function glossary() {
  const m = new Map(); DATA.chapters.forEach(c => c.cards.forEach(k => { const t = k.term.toLowerCase(); if (!m.has(t)) m.set(t, { ...k, c }); }));
  $('#glossary-list').replaceChildren(...[...m.values()].sort((a, b) => a.term.localeCompare(b.term)).flatMap(k => [h('dt', {}, k.term), h('dd', {}, k.def, ' ', h('a', { href: '#' + k.c.slug }, k.c.title))]));
}

/* home */
function home() {
  const box = $('#home-parts');
  for (const p of DATA.parts) { const cs = DATA.chapters.filter(c => c.part === p.id); if (cs.length) box.append(h('div', {}, h('h3', {}, p.title), h('p', {}, p.about)), h('ol', {}, cs.map(c => h('li', {}, h('a', { href: '#' + c.slug }, `${c.num}. ${c.title}`, h('span', {}, `${c.minutes} min`)))))); }
  const mins = DATA.chapters.reduce((a, c) => a + c.minutes, 0), plan = $('#plan');
  const out = h('div', { role: 'status' });
  const draw = v => { /* practice takes about 3x reading time */
    const total = mins / 60 * 4, weeks = Math.max(1, Math.ceil(total / v)), rows = []; let acc = 0;
    DATA.chapters.forEach(c => { const w = Math.min(weeks, Math.floor(acc / v) + 1); (rows[w] ||= []).push(c); acc += c.minutes / 60 * 4; });
    out.replaceChildren(h('p', {}, h('b', {}, `About ${weeks} weeks.`), ` This counts ${Math.round(mins / 60)} hours of reading, plus three times that for labs, exercises and fixes.`), h('div', { class: 'tablewrap' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Start in week'), h('th', {}, 'Chapters'))), h('tbody', {}, rows.map((cs, w) => cs ? h('tr', {}, h('td', {}, w), h('td', {}, cs.map((c, i) => [i ? ', ' : '', h('a', { href: '#' + c.slug }, c.title)]))) : null).filter(Boolean)))));
  };
  const s = ui.slider({ label: 'Hours you can study each week', min: 2, max: 25, value: 8, format: v => v + ' hours', onInput: draw }); plan.append(s.el, out); draw(8);
}

/* routing: #slug or #slug/section-id */
const pages = $$('main>article');
function show() {
  const [slug, sec] = decodeURIComponent(location.hash.slice(1)).split('/');
  const el = $('#ch-' + CSS.escape(slug || 'home')) || $('#' + CSS.escape(slug || 'home') + '.page') || $('#home');
  const changed = el.hidden; pages.forEach(p => p.hidden = p !== el); mount(el);
  $$('#nav a').forEach(a => a.dataset.slug === slug ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $('#side').classList.remove('open'); $('#menu').setAttribute('aria-expanded', 'false');
  document.title = ($('h1', el)?.textContent || 'AI engineering') + ' | AI engineering, end to end';
  const t = sec && document.getElementById(sec);
  if (t) t.scrollIntoView(); else if (changed) { scrollTo(0, 0); $('h1', el)?.focus?.({ preventScroll: true }); }
}
exam(); cards(); library(); glossary(); home(); progress();
addEventListener('hashchange', show);
addEventListener('DOMContentLoaded', show); if (document.readyState !== 'loading') setTimeout(show);
addEventListener('beforeprint', () => mount(document));

/* self-check used by tools/check.mjs */
window.__selfcheck = async () => {
  const bad = [], add = (where, m) => bad.push(`${where}: ${m}`);
  const ids = {}; $$('[id]').forEach(e => { ids[e.id] = (ids[e.id] || 0) + 1; }); Object.entries(ids).forEach(([k, n]) => n > 1 && add('page', 'duplicate id ' + k));
  for (const p of pages) {
    pages.forEach(x => x.hidden = x !== p); mount(p); await new Promise(r => setTimeout(r, 30)); const w = p.id;
    const lim = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > lim + 1) { add(w, `page scrolls sideways (${document.documentElement.scrollWidth} > ${lim})`); $$('*', p).filter(e => e.getBoundingClientRect().right > lim + 1 && !e.closest('.scroll,.tablewrap,pre,svg')).slice(0, 3).forEach(e => add(w, `  too wide: <${e.tagName.toLowerCase()} class="${e.className}"> ${e.textContent.slice(0, 50)}`)); }
    for (const s of $$('figure.diagram svg', p)) {
      const vb = s.viewBox.baseVal; if (!vb || !vb.width) { add(w, 'svg without viewBox'); continue; }
      if (!s.getAttribute('aria-label')) add(w, 'svg without aria-label');
      const sr = s.getBoundingClientRect(), k = vb.width / sr.width;
      const R = e => { const r = e.getBoundingClientRect(); return { x: (r.left - sr.left) * k, y: (r.top - sr.top) * k, w: r.width * k, h: r.height * k }; };
      const tx = $$('text', s).filter(t => t.textContent.trim()).map(t => ({ t: t.textContent.trim().slice(0, 45), r: R(t) }));
      const bx = $$('rect', s).map(R).filter(r => r.w < vb.width * .95);
      tx.forEach((a, i) => {
        if (a.r.x < -1 || a.r.y < -1 || a.r.x + a.r.w > vb.width + 1 || a.r.y + a.r.h > vb.height + 1) add(w, `svg text outside drawing: "${a.t}"`);
        const cx = a.r.x + a.r.w / 2, cy = a.r.y + a.r.h / 2;
        const inb = bx.filter(b => cx > b.x && cx < b.x + b.w && cy > b.y && cy < b.y + b.h).sort((m, n) => m.w * m.h - n.w * n.h)[0];
        if (inb && (a.r.x < inb.x + 2 || a.r.x + a.r.w > inb.x + inb.w - 2)) add(w, `svg text wider than its box: "${a.t}"`);
        tx.slice(i + 1).forEach(b => { const ox = Math.min(a.r.x + a.r.w, b.r.x + b.r.w) - Math.max(a.r.x, b.r.x), oy = Math.min(a.r.y + a.r.h, b.r.y + b.r.h) - Math.max(a.r.y, b.r.y); if (ox > 3 && oy > 7) add(w, `svg texts overlap: "${a.t}" / "${b.t}"`); });
      });
    }
    $$('a[href^="#"]', p).forEach(a => { const [s, sec] = a.getAttribute('href').slice(1).split('/'); if (s && !document.getElementById('ch-' + s) && !document.getElementById(s) && !DATA.partial) add(w, 'dead internal link #' + s); if (sec && !document.getElementById(sec)) add(w, 'dead section link ' + sec); });
    for (const l of $$('.lab', p)) { /* smoke test every control */
      if (l.textContent.trim().length < 60) add(w, 'lab looks empty: ' + l.dataset.lab);
      for (const c of $$('input,select', l)) { if (c.type === 'range') { for (const v of [c.min, c.max]) { c.value = v; c.dispatchEvent(new Event('input', { bubbles: true })); } } else if (c.type === 'checkbox') { c.click(); c.click(); } else { c.dispatchEvent(new Event('input', { bubbles: true })); c.dispatchEvent(new Event('change', { bubbles: true })); } }
      for (const b of $$('button', l).slice(0, 25)) if (!b.disabled && b.isConnected) { b.click(); await new Promise(r => setTimeout(r, 15)); }
      if (/\b(NaN|undefined|\[object Object\])\b/.test(l.textContent)) add(w, 'lab shows NaN/undefined: ' + l.dataset.lab);
      if (document.documentElement.scrollWidth > lim + 1) add(w, 'lab makes page scroll sideways: ' + l.dataset.lab);
    }
  }
  await new Promise(r => setTimeout(r, 400)); show();
  return { problems: [...new Set(bad)], errors: [...new Set(errors)] };
};
})();
