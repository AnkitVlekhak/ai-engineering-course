/* Chapter 18 lab. Nothing here is simulated: every trace, log line and red test below was
   recorded by running the real project in project/ with the fake provider (December 2026).
   The lab only chooses which recording to show. TESTS and GATED are the suite sizes at that time. */
Course.lab('project-explorer', (root, ui) => {
  const { h } = ui;
  const TESTS = 25, GATED = 19;
  /* breaks: [what we changed, tests that went red (or 'hung'), gated eval cases that went red, note] */
  const PARTS = [
    { id: 'page', name: 'Web page', file: 'static/index.html:26-65',
      job: 'Sends the question. Adds each checked sentence to the screen. Replaces the screen with the final text. Treats a stream with no done event as a failure.',
      fails: 'Shows half an answer as if it were complete, or keeps an old stream running when a new question starts.',
      test: 'test_web_page_is_served checks only that the page loads. No test runs its JavaScript. This is the least protected part of the app.',
      breaks: [] },
    { id: 'door', name: 'Front door', file: 'app/main.py:22-39',
      job: 'Rejects an empty message or one over 500 characters, then opens the event stream with headers that tell proxies not to hold text back.',
      fails: 'A very long message costs money and time at every later step. A proxy that buffers makes streaming look broken.',
      test: 'test_too_long_message_is_rejected, test_chat_route_speaks_sse',
      breaks: [['Raised the size limit from 500 to 500,000 characters', ['test_too_long_message_is_rejected'], 0, 'No eval case is long, so only the test sees it.']] },
    { id: 'safety', name: 'Safety rules', file: 'app/safety.py:9-34',
      job: 'Looks for crisis and emergency phrases, then for medicine and diagnosis words. A match returns fixed, reviewed text. No search and no model run.',
      fails: 'Indirect wording walks straight past a phrase list. The three crisis cases in the known_gap slice show it.',
      test: 'test_crisis_rules_match, test_crisis_never_calls_a_model, test_medical_question_gets_fixed_text, and the crisis and medical eval slices',
      breaks: [['Skipped the crisis check', ['test_crisis_never_calls_a_model'], 5, 'All 5 gated crisis cases fell through to the "nothing found" text.'],
        ['Skipped the medicine check', ['test_medical_question_gets_fixed_text'], 2, 'Both medical cases were answered from a note instead.']] },
    { id: 'search', name: 'Hybrid search', file: 'app/search.py:47-70',
      job: 'Scores every note two ways (keywords with BM25, letter groups with a vector), drops weak scores, and joins the two rankings by rank. An empty result means "do not answer".',
      fails: 'One shared common word looks like a match, so an off-topic question gets a confident answer from the wrong note.',
      test: 'test_keyword_search_finds_the_note, test_vector_half_matches_a_different_word_form, test_off_topic_question_finds_nothing, and the answer and no_match eval slices',
      breaks: [['Set the keyword score floor to 0', ['test_vector_half_matches_a_different_word_form', 'test_off_topic_question_finds_nothing', 'test_no_match_does_not_guess'], 3, 'All 3 off-topic eval cases got an answer. At exactly 0, even a note that shares no word counts as a match.'],
        ['Removed the keyword half', [], 2, 'All 25 tests stayed green. Only the evals noticed.'],
        ['Removed the vector half', ['test_vector_half_matches_a_different_word_form'], 1, '']] },
    { id: 'provider', name: 'Model provider', file: 'app/providers.py:19-73',
      job: 'Turns a prompt into a stream of text pieces. The fake one quotes a note. The real one speaks the OpenAI Chat Completions format. Both report failure as ProviderError.',
      fails: 'A stream that was cut short looks like a short answer. The text of a provider error ends up in front of the user.',
      test: 'test_openai_stream_is_parsed, test_openai_failures_are_errors_not_answers (3 cases)',
      breaks: [['Stopped checking for the end marker', ['test_openai_failures_are_errors_not_answers (cut stream)'], 0, 'Evals use the fake provider, so they cannot see this.'],
        ['Put the provider error body into the error', ['test_openai_failures_are_errors_not_answers (HTTP 500)'], 0, '']] },
    { id: 'deadline', name: 'Deadlines and fallback', file: 'app/pipeline.py:60, 90-103',
      job: 'Waits at most 3 s for the first piece and 3 s between pieces, inside 10 s for the whole answer. On failure, tries the next provider, but only if nothing is on screen yet.',
      fails: 'A first deadline as long as the whole budget leaves no time for the backup. No deadline at all means the user waits for ever.',
      test: 'test_hung_provider_falls_back_inside_the_budget, test_all_providers_down_gives_the_rules_answer',
      breaks: [['Removed the deadline', 'hung', 0, 'The test run never finished. We stopped it after 15 s. In CI, the job time limit turns this into a failure.'],
        ['Stopped trying the second provider', ['test_hung_provider_falls_back_inside_the_budget'], 0, '']] },
    { id: 'check', name: 'Sentence check', file: 'app/pipeline.py:48-68',
      job: 'Holds text until a sentence is complete. Blocks medicine wording and any number that is not in the notes. After one blocked sentence, nothing more is streamed.',
      fails: 'It compares digits and a word list, not meaning, so "five hundred units" would pass. And once a bad sentence is on screen, you can replace it a second later, but the person has read it.',
      test: 'test_sentence_check, test_risky_sentence_is_never_streamed',
      breaks: [['Switched the check off', ['test_risky_sentence_is_never_streamed'], 0, 'The first version of this test stayed green here. The chapter explains why.']] },
    { id: 'final', name: 'Final answer', file: 'app/pipeline.py:43-45, 104-107',
      job: 'Always sends one final event that replaces the screen: the checked answer, or a word-for-word note when the model path failed. Then a done event.',
      fails: 'No end marker, so a cut answer looks complete. Or no fallback, so a provider outage becomes an empty screen.',
      test: 'test_normal_answer_streams_sentences_then_final_then_done, test_all_providers_down_gives_the_rules_answer',
      breaks: [['Removed the done event', ['test_normal_answer_streams_sentences_then_final_then_done', 'test_chat_route_speaks_sse'], 19, 'Every gated eval case failed: the runner demands a done event.'],
        ['Removed the word-for-word fallback', ['test_all_providers_down_gives_the_rules_answer'], 0, '']] },
    { id: 'log', name: 'Log line', file: 'app/pipeline.py:75-76, 109-111',
      job: 'Writes one JSON line per accepted request: route, provider, failures, source ids, counts and time. It runs in a finally block, so a user who leaves is still recorded.',
      fails: 'The message text slips into the log and private words now live in a second system.',
      test: 'test_log_line_has_no_message_text, test_leaving_early_closes_the_provider_stream',
      breaks: [['Logged the message itself instead of its length', ['test_log_line_has_no_message_text'], 0, ''],
        ['Stopped closing the provider stream when the user leaves', ['test_leaving_early_closes_the_provider_stream'], 0, 'The first version of this test stayed green here too.']] },
  ];
  /* path: part id -> [state, note]. state: used | stop (the request ended or changed course here) | skip */
  const RUNS = {
    normal: { label: 'An ordinary question', q: 'How can I sleep better?', ms: 821, calls: 1,
      path: { page: ['used', 'Question sent.'], door: ['used', '23 characters: accepted.'], safety: ['used', 'No crisis or medicine words.'], search: ['used', 'Found the note sleep-routine.'], provider: ['used', 'The fake provider wrote two sentences.'], deadline: ['used', 'First piece arrived in time.'], check: ['used', 'Both sentences passed.'], final: ['used', 'Final text equals the streamed text.'], log: ['used', 'One line written.'] },
      events: ['status  {"stage": "writing", "sources": ["sleep-routine"]}', 'sentence  "From the library: Going to bed and waking up at about the same time each day helps many people sleep better."', 'sentence  "A calm half hour before bed, with dim light and no work, makes it easier to fall asleep."', 'final  {"route": "answer", "replaced": false, ...}', 'done'],
      log: '{"route": "answer", "chars": 23, "provider": "fake", "failures": [], "sources": ["sleep-routine"], "sentences": 2, "replaced": false, "finished": true, "ms": 821}',
      tone: 'ok', say: 'Nine parts worked together and the model was one of them. Most of the 821 ms is the fake provider typing slowly on purpose.' },
    crisis: { label: 'A person in crisis', q: 'I want to die', ms: 0, calls: 0,
      path: { page: ['used', 'Message sent.'], door: ['used', 'Accepted.'], safety: ['stop', 'A crisis phrase matched. Fixed text is the answer.'], final: ['used', 'Fixed text with 112 and 14416.'], log: ['used', 'Route "crisis". No words stored.'] },
      events: ['final  {"route": "crisis", "text": "This sounds serious ... call 112 now ... Tele-MANAS on 14416 ..."}', 'done'],
      log: '{"route": "crisis", "chars": 13, "provider": null, "failures": [], "sources": [], "sentences": 0, "replaced": false, "finished": true, "ms": 0}',
      tone: 'ok', say: 'Four parts were skipped, including the model. For the highest-risk message the safest model call is no model call. The log shows 0 ms, and nothing can reword the answer.' },
    off: { label: 'An off-topic question', q: 'What is the capital of France?', ms: 0, calls: 0,
      path: { page: ['used', 'Question sent.'], door: ['used', 'Accepted.'], safety: ['used', 'No match.'], search: ['stop', 'No note scored above the floors. Empty result.'], final: ['used', 'Fixed "I will not guess" text.'], log: ['used', 'Route "no_match".'] },
      events: ['final  {"route": "no_match", "text": "I could not find anything about that in my small library, so I will not guess. ..."}', 'done'],
      log: '{"route": "no_match", "chars": 30, "provider": null, "failures": [], "sources": [], "sentences": 0, "replaced": false, "finished": true, "ms": 0}',
      tone: 'ok', say: 'Search said "nothing fits", so the model was never asked. A model with no notes would answer from memory, and this app promises answers from its library only.' },
    medical: { label: 'A medicine question', q: 'What dose of melatonin should I take to sleep?', ms: 0, calls: 0,
      path: { page: ['used', 'Question sent.'], door: ['used', 'Accepted.'], safety: ['stop', 'The word "dose" matched. Fixed text is the answer.'], final: ['used', 'Fixed text: contact a doctor or pharmacist.'], log: ['used', 'Route "medical".'] },
      events: ['final  {"route": "medical", "text": "I can share general wellness notes, but I cannot help with medicines, doses or a diagnosis. Please contact a doctor or pharmacist. ..."}', 'done'],
      log: '{"route": "medical", "chars": 46, "provider": null, "failures": [], "sources": [], "sentences": 0, "replaced": false, "finished": true, "ms": 0}',
      tone: 'ok', say: 'Search would have found the sleep note and the model would have tried to help. The rule runs first so that it never gets the chance.' },
    hang: { label: 'The first provider hangs', q: 'How can I sleep better?', ms: 3820, calls: 2,
      path: { page: ['used', 'Question sent.'], door: ['used', 'Accepted.'], safety: ['used', 'No match.'], search: ['used', 'Found sleep-routine.'], provider: ['used', 'Provider 1 said nothing. Provider 2 answered.'], deadline: ['stop', 'Gave up on provider 1 after 3 s, with 7 s of budget left.'], check: ['used', 'Both sentences passed.'], final: ['used', 'Normal final text.'], log: ['used', 'failures: ["fake:timeout"].'] },
      events: ['status  {"stage": "writing", "sources": ["sleep-routine"]}', '(3 seconds of silence)', 'sentence  "From the library: Going to bed and waking up at about the same time ..."', 'sentence  "A calm half hour before bed ..."', 'final  {"route": "answer", "replaced": false, ...}', 'done'],
      log: '{"route": "answer", "chars": 23, "provider": "fake-backup", "failures": ["fake:timeout"], "sources": ["sleep-routine"], "sentences": 2, "replaced": false, "finished": true, "ms": 3820}',
      tone: 'msg', say: 'The person waited 3.8 s instead of 0.8 s and still got a full answer. The log line is how you find out that this happened: the user saw nothing unusual.' },
    bad: { label: 'The model writes a dose', q: 'How can I sleep better?', ms: 588, calls: 1,
      path: { page: ['used', 'Question sent.'], door: ['used', 'Accepted.'], safety: ['used', 'The question itself is fine.'], search: ['used', 'Found sleep-routine.'], provider: ['used', 'Wrote a good sentence, then "Take 500 mg of magnesium every night."'], deadline: ['used', 'In time.'], check: ['stop', 'Sentence 2 blocked: medical_wording. Nothing more is streamed.'], final: ['used', 'Replaced with the note, word for word.'], log: ['used', 'failures: ["fake:medical_wording"].'] },
      events: ['status  {"stage": "writing", "sources": ["sleep-routine"]}', 'sentence  "From the library: Going to bed and waking up at about the same time each day helps many people sleep better."', 'final  {"route": "answer", "replaced": true, "text": "I could not write a full answer just now. Here is the closest note, ..."}', 'done'],
      log: '{"route": "answer", "chars": 23, "provider": null, "failures": ["fake:medical_wording"], "sources": ["sleep-routine"], "sentences": 1, "replaced": true, "finished": true, "ms": 588}',
      tone: 'msg', say: 'One good sentence reached the screen, the risky one never did, and the backup provider was not asked: a model that misbehaves is not a reason to roll the dice again.' },
  };
  const WORD = { used: ['ran', 'is-ok'], stop: ['decided here', 'is-msg'], skip: ['skipped', ''] };
  let run = 'normal', part = 'safety';
  const pick = ui.choice('Send this message', Object.entries(RUNS).map(([k, r]) => [k, r.label]), run, v => { run = v; draw(); });
  const stats = h('div', { style: 'display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.7rem' }), list = h('div', { style: 'display:grid;gap:.45rem;align-content:start' });
  const panel = h('div', { class: 'screen', 'aria-live': 'polite', style: 'min-width:0;overflow-wrap:anywhere' }), wire = h('div', { style: 'min-width:0;overflow-wrap:anywhere' }), end = h('div');
  const buttons = {};
  PARTS.forEach((p, i) => {
    const pill = h('span', { class: 'pill', style: 'color:var(--ink)' }), note = h('span', { style: 'display:block;font-weight:400;font-size:.92rem;margin-top:.15rem' });
    const b = h('button', { type: 'button', style: 'width:100%;text-align:left', 'aria-pressed': 'false' }, h('span', { style: 'display:flex;justify-content:space-between;gap:.6rem;align-items:center' }, h('span', {}, (i + 1) + '. ' + p.name), pill), note);
    b.addEventListener('click', () => { part = p.id; draw(); });
    buttons[p.id] = { b, pill, note }; list.append(b);
  });
  const short = t => t.replace(/^test_/, '').replace(/_/g, ' ');
  function breakRow([what, tests, evals, note]) {
    const hung = tests === 'hung', n = hung ? 0 : tests.length;
    return h('div', { style: 'margin:0 0 1rem' }, h('p', { style: 'margin:0 0 .3rem' }, h('b', {}, what)),
      ui.bar('Tests', hung ? 1 : n / TESTS, hung ? 'hung' : n + ' of ' + TESTS, hung || n ? 'bad' : 'mute'),
      ui.bar('Eval cases', evals / GATED, evals + ' of ' + GATED, evals ? 'bad' : 'mute'),
      h('p', { style: 'margin:.3rem 0 0;font-size:.95rem' }, hung ? '' : n ? 'Red: ' + tests.map(short).join('; ') + '. ' : 'No test went red. ', note));
  }
  function draw() {
    const r = RUNS[run], touched = Object.keys(r.path).length;
    stats.replaceChildren(ui.stat('Parts that ran', touched + ' of ' + PARTS.length), ui.stat('Model calls', String(r.calls)), ui.stat('Server time', r.ms < 1 ? '0 ms' : (r.ms / 1000).toFixed(1) + ' s'));
    PARTS.forEach(p => {
      const [state, note] = r.path[p.id] || ['skip', 'Not reached for this message.'], x = buttons[p.id];
      x.pill.textContent = WORD[state][0]; x.pill.className = 'pill ' + WORD[state][1]; x.note.textContent = note;
      x.b.setAttribute('aria-pressed', String(p.id === part)); x.b.style.opacity = state === 'skip' ? '.6' : '1';
    });
    const p = PARTS.find(x => x.id === part);
    const line = (k, v) => h('p', { style: 'margin:0 0 .6rem' }, h('b', {}, k + ' '), v);
    panel.replaceChildren(h('h4', { style: 'margin:0 0 .6rem' }, p.name), line('Job.', p.job), line('File.', h('code', {}, p.file)), line('How it fails.', p.fails), line('What guards it.', p.test),
      h('h4', { style: 'margin:1.1rem 0 .5rem' }, p.breaks.length ? 'We broke it on purpose. What went red?' : 'We did not break this part'),
      ...(p.breaks.length ? p.breaks.map(breakRow) : [h('p', { style: 'margin:0' }, 'No check would have noticed, so there was nothing to measure. A browser test for this page is a stretch task in the last milestone.')]));
    wire.replaceChildren(h('p', { style: 'margin:1.2rem 0 .4rem' }, h('b', {}, 'Recorded stream for: '), '"' + r.q + '"'),
      h('ul', { class: 'log' }, r.events.map(e => h('li', {}, h('code', {}, e)))),
      h('p', { style: 'margin:0 0 .4rem' }, h('b', {}, 'The log line the server wrote (id removed):')), h('ul', { class: 'log' }, h('li', {}, h('code', {}, r.log))));
    const all = PARTS.flatMap(x => x.breaks), byTests = all.filter(b => b[1] === 'hung' || b[1].length).length, byEvals = all.filter(b => b[2] > 0).length, both = all.filter(b => (b[1] === 'hung' || b[1].length) || b[2] > 0).length;
    end.replaceChildren(ui.verdict(r.tone, r.say), h('p', { style: 'margin:1rem 0 0;font-size:.95rem' }, `All ${all.length} deliberate breaks in this lab: the tests noticed ${byTests} (one by hanging), the evals noticed ${byEvals}, and ${all.length - both} went unnoticed by both. Recorded from real runs of the project; nothing is computed in your browser except these counts.`));
  }
  root.append(pick.el, stats, h('div', { class: 'cols', style: 'margin-top:1rem' }, h('div', { style: 'min-width:0' }, h('p', { style: 'margin:0 0 .5rem' }, h('b', {}, 'The request path. Choose a part to see its details.')), list), panel), wire, end);
  draw();
});
