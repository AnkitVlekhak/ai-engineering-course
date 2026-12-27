# AI engineering, end to end

A free, interactive course in one HTML file: 19 chapters, diagrams, labs, quizzes, flashcards and a final exam. It follows one message through an AI system, from the first request to monitoring in production.

**Read it:** open `index.html` in a browser. It works offline. Your progress stays in your browser.

**Build along:** [`project/`](project/) is a small, complete AI app with streaming, hybrid search, fallbacks, safety checks, tests and evals. It runs without an API key.

## Change the course

The page is built from `src/`:

```bash
python3 tools/build.py                 # builds index.html
node tools/check.mjs index.html        # checks every page, diagram and lab (needs Node 22+ and Google Chrome on macOS)
python3 tools/links.py                 # checks outside links
```

## Good to know

- Written with AI help and checked by automated tests and AI reviewers. Mistakes are possible, so please open an issue if you find one.
- Model names, prices and laws were checked in December 2026 and will change.
- Examples are invented. Nothing here is medical or legal advice, and the companion app is for learning, not for real users.
- Fonts are Bricolage Grotesque and Atkinson Hyperlegible Next and Mono, under the SIL Open Font License (`src/fonts/licences/`).
