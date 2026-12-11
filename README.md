# MOFLUENT — stage 1 (static build)

English learning platform, A1 to C2 per CEFR. This folder is the whole site: no build step,
no dependencies, no server code. Open `index.html` through any static host.

## What is live right now

- **Homepage** — identity, the six levels, features, a live dashboard preview, featured stories, how it works.
- **A1 level** — complete, with real content:
  - 100 words in 10 topics (`data/a1/vocabulary.json`): Arabic meaning, type, example, translation, audio, favourites, search, practice quiz.
  - 10 reading pieces, about 1,550 words (`data/a1/reading.json`): a player that highlights the sentence being read, tap-a-word lookup, Slow / Normal / Challenge modes, 5 questions each (50 questions).
  - 5 listening conversations (`data/a1/listening.json`): two-voice playback, three speeds, listen-without-reading mode, 25 questions.
  - 10 grammar lessons (`data/a1/grammar.json`) explained in Arabic, with examples, common mistakes and 40 exercises.
  - Speaking (`data/a1/speaking.json`): 22 prompts with model answers and real microphone recording.
  - Writing (`data/a1/writing.json`): 6 tasks with an on-device checker (spelling against the course corpus, capitals, punctuation, sentence length, repeated words).
  - 7 challenge games built from the same words.
  - A1 level test (20 questions) and a 24-question placement test (`data/a1/tests.json`).
  - Dashboard (streak, XP, badges, daily tasks, per-skill progress) and smart revision (spaced repetition).
- A2 to C2 pages exist with an honest "still being written" state, with no placeholder content.

## What is NOT built yet (stage 2)

- **Accounts, cross-device progress, admin dashboard.** GitHub Pages serves static files only, so
  these need a real backend (Supabase or Firebase free tier, or a paid host). The UI is ready to be
  wired to one; nothing is simulated.
- **AI writing correction** and **pronunciation scoring** need a paid service and an API key. The
  writing lab states exactly what it checks locally, and the speaking page says no score exists yet.
- A2 to C2 content.

## File map

```
index.html            homepage
level.html?level=a1   level page (8 sections, availability notice)
vocabulary.html       word list, search, favourites, practice quiz
reading.html          library      read.html?id=...    reader + player + quiz
listening.html        library      listen.html?id=...  conversation player + quiz
grammar.html          lesson list  (+ ?lesson=id)
speaking.html         prompts + recording
writing.html          tasks + on-device checker
challenges.html       7 games
tests.html            level test      placement.html   placement test
dashboard.html        progress        revision.html    spaced repetition
assets/css/style.css  design system (tokens, components, responsive)
assets/js/core.js     i18n, storage, speech player, quiz engine, word popup, chrome
assets/js/test-runner.js  shared test runner
data/a1/*.json        all content: edit these, never the HTML, to add material
```

## Adding content

Everything is data. Add a word to `vocabulary.json`, a piece to `reading.json`, a lesson to
`grammar.json`, and it appears in the UI, the games, the dictionary popup and revision with no
code change. `MF.splitSentences` handles sentence highlighting; audio is the browser's English
voice, so no audio files are needed.

## Progress storage

`localStorage` key `mofluent.v1`: words and review dates, favourites, per-piece reading and
listening scores, grammar lessons, writing drafts, test scores, streak, XP, badges, activity.
`MF.store` in `core.js` is the only code that touches it, so swapping in a backend means
replacing those methods.
