# SlideCram

[![CI](https://github.com/moody-rohy/slidecram/actions/workflows/ci.yml/badge.svg)](https://github.com/moody-rohy/slidecram/actions/workflows/ci.yml)

**Live app: [slidecram.vercel.app](https://slidecram.vercel.app)** · [Example deck](https://slidecram.vercel.app/deck/example)

> Upload lecture slides (PDF or PowerPoint) and get exam-ready flashcards in about a minute, each grounded in (and linked to) the slide it came from. Study them in the browser (flip cards, memorize mode, quizzes) or export to Anki, Quizlet or CSV.

![SlideCram demo: hero demo, swipe-to-grade Memorize mode and Test mode](docs/demo.gif)

[![Watch the 20-second launch video](public/media/slidecram-launch.jpg)](https://slidecram.vercel.app/media/slidecram-launch.mp4)

▶ **[Watch the 20-second launch video](https://slidecram.vercel.app/media/slidecram-launch.mp4)** (with sound)

## Why I built it

I'm a Computer Science student at APU Kuala Lumpur, and every week I turn lecture slides into flashcards for exam prep. Doing it by hand means skipping the agenda and admin slides, rewriting bullet fragments into something memorisable, and formatting everything for a flashcard app. SlideCram does that in one step, and it's free for other students to use.

I originally studied with Cram.com. When Cram shut down on 9 November 2026, I rebuilt its study modes into SlideCram, so the whole loop (slides → cards → studying) now happens in one place.

## Features

- **PDF or PowerPoint in, flashcards out:** up to 25 MB / 150 slides. The file is read in the browser and never uploaded.
- **PowerPoint (.pptx):** reads text, tables, equations and SmartArt in the order the slides are shown. Pictures, charts and speaker notes are skipped, so export picture-heavy lectures as a PDF.
- **Scanned slides and diagrams:** if a PDF has no text layer, pages are rendered in the browser and read by Gemini vision. In normal decks, slides that are mostly a diagram or chart get a short factual description, so they produce cards too.
- **Exam-focused:** finds definitions, comparisons, processes, formulas and key lists; skips title, agenda, learning-outcome, assessment and lecturer-contact slides.
- **Made for memorising:** short fronts, plain-English backs, mnemonics, "X vs Y" comparisons, acronym breakdowns and optional **fill-in-the-blank** cards. Choose **Quick revision** (~20 cards) or **Full exam prep** (up to 60).
- **Grounded with RAG:** every card is written only from retrieved slide text and shows its **source slide number**. On the deck page, tap the number to read that slide's text.
- **Add your own cards:** the deck's creator can add cards by hand (up to 200 cards in a deck). They say "Added by you" instead of a slide number.
- **Study modes:** **Review** (spaced repetition: cards come back after 1, 3, 7, 16 and 35 days, missed cards tomorrow, max 20 new a day; set an optional **exam date** and intervals shorten so every card comes back at least twice before it), **Cards** (3D flip cards), **Memorize** (swipe right if you knew it, left if you didn't; missed cards repeat) and **Test** (multiple choice with same-topic distractors; fill-in-the-blank answers are never mixed with definitions).
- **Fluid, Apple-style interactions:** cards follow your finger 1:1, carry your swipe velocity into a spring, use momentum projection to decide and rubber-band where a swipe isn't allowed. Keyboard shortcuts throughout; reduced-motion and reduced-transparency respected.
- **Your decks:** every deck you make or review is listed on the homepage with today's due count. **Combine** several lectures into one de-duplicated exam deck of up to 150 cards. If there are more, every lecture keeps a fair share of its most important cards, and you are told how many were left out.
- **Works offline and installs as an app** (PWA): decks you've opened can be studied with no signal.
- **Share links with previews:** deck links show a rich preview (title, card count, a sample card) in WhatsApp, Telegram and other link previews. Share links are view-only; the creator keeps a private edit link.
- **Three exports:** import text (`term[definition|…`, works in Quizlet with custom separators), Anki (tab-separated `.txt` with topic tags), CSV.
- **Built for a free tier:** 5 decks a day per device (with higher caps per network and overall), streamed progress, model fallback, clear errors. Decks stay while you use them; unused ones auto-delete within 90 days.

## Architecture

```mermaid
flowchart LR
    A[Student's browser<br/>PDF or PPTX upload] -->|unpdf / fflate: text per slide<br/>file never leaves device| B[Rule-based filter<br/>drop title/agenda/admin slides]
    A -->|scanned pages or diagram slides<br/>rendered to JPEG| V[/api/vision<br/>Gemini vision: OCR + diagram descriptions/]
    V --> B
    B --> C[/api/generate<br/>Next.js route, streams progress/]
    C --> D[Chunk ~500 tokens<br/>with Slide N markers]
    D --> E[Gemini embeddings<br/>768-dim]
    E --> F[(Supabase Postgres<br/>pgvector HNSW)]
    C --> G[Concept extraction<br/>1 call over deck outline<br/>structured JSON + Zod]
    G --> H[Per concept:<br/>match_chunks top 4]
    F --> H
    H --> I[Grounded card writing<br/>batched calls, cite slide or return null]
    I --> J[Quality pass<br/>citation check, dedupe cos > 0.92,<br/>cap 60, sort by topic and slide]
    J --> K[(decks + cards)]
    K --> L[Review UI<br/>edit / delete / regenerate / filter]
    L --> S[Study modes<br/>Review spaced repetition · Cards · Memorize · Test]
    L --> M[Export<br/>Quizlet text · Anki · CSV]
```

## How the AI works

**1. Extract and filter (no AI).** Text is extracted per slide in the browser with `unpdf`. Cheap rules then drop empty slides, cover slides ("Lecture 3"), and slides headed "Agenda", "Learning Outcomes", "Assessment", "References" or containing lecturer contact details. This saves tokens and stops the model from ever seeing "Consultation hours: Tue 2-4pm".

**2. Chunk and embed.** Kept slides are merged into ~500-token chunks. Every slide inside a chunk is prefixed with `[Slide N]`, so a retrieved chunk can always be traced back to an exact slide. Chunks are embedded (768 dimensions) and stored in pgvector with an HNSW cosine index.

**3. Find concepts (one call).** The model gets a condensed outline of the whole deck and is asked to think like the examiner: list the concepts a student must memorise, each typed (definition, comparison, process, formula, list) with an importance score of 1-5. Structured output (`responseJsonSchema`) gives the shape; Zod validates it, and slide numbers that don't exist are discarded.

**4. Write cards with retrieval (RAG).** For each concept, the top 4 most similar chunks are retrieved with a `match_chunks` SQL function. The model writes 1-2 cards per concept **using only those excerpts**, and must cite a slide. Returning `null` ("the slides don't support this") is explicitly allowed, which reduces made-up content. Any card citing a slide that wasn't among its retrieved excerpts is dropped automatically. Concepts are sent in batches of five, each with its own excerpts, so a 40-concept deck takes ~8 calls instead of 40, which matters on a free tier. A batch that fails is tried once more; if it fails again, the deck page says how many concepts have no cards.

**5. Quality pass.** Exact duplicates are removed, then near-duplicates (embedding cosine similarity > 0.92, keeping the more important card). The deck is capped at 60 cards (least important cut first) and sorted by topic, in the order topics appear in the lecture, then by slide.

### Prompt design

Prompts live in [`lib/prompts/`](lib/prompts) as versioned, commented template files (`concepts.v1.ts` → `concepts.v2.ts`, `cards.v1.ts` → `cards.v2.ts`, `regenerate.v1.ts`, `vision.v1.ts`). Older versions are kept so the changes are visible: v2 of the concept prompt asks for one concept per examinable fact after v1 produced too few cards with Flash-Lite, and v2 of the card prompt adds fill-in-the-blank cards. Each starts with a **Design notes** block explaining its choices: an outline instead of full text for concept extraction, an explicit "never include" list for admin content, "null is a valid answer" for grounding, citation rules, word limits that force rephrasing over copying, and mnemonics only "where they clearly help". Every deck records which prompt versions produced it (`decks.prompt_versions`), so prompt changes can be compared.

To change a prompt: copy `cards.v1.ts` to `cards.v2.ts`, edit it, bump `version`, and point the import in `lib/prompts/index.ts` at the new file. `npm test` checks every template renders with no missing placeholders.

### Models

The brief specified `gemini-2.5-flash` and `text-embedding-004`. When I checked Google's deprecation page (Dec 2026), `text-embedding-004` had been shut down (14 Jan 2026) and `gemini-2.5-flash` was only available to existing users, with Gemini 3.8 Flash / 3.5 Flash-Lite recommended for new projects. So SlideCram uses:

- **Generation:** tries `gemini-3.5-flash-lite`, then `gemini-3.8-flash`, then `gemini-2.5-flash`. Any failure other than a bad key (retired model, quota, overload, timeout) moves on to the next model, and every call has a 60-second timeout. In live testing on the free tier, 3.8 Flash was often overloaded, so the fast, reliable Flash-Lite goes first. Configurable via `GEMINI_MODELS`.
- **Embeddings:** `gemini-embedding-001` with `outputDimensionality: 768` (vectors re-normalised), configurable via `GEMINI_EMBEDDING_MODEL`.

To check that every model responds, call `/api/health?ai` with an `x-health-secret` header matching the `HEALTH_SECRET` environment variable (it spends quota, so it is locked without one). Plain `/api/health` is open and only checks configuration and the database.

## Tech stack

| Layer | Choice |
| --- | --- |
| App | Next.js 15 (App Router), TypeScript, Tailwind CSS v4 |
| AI | Google Gemini API via `@google/genai` (structured JSON output) |
| Retrieval | Supabase Postgres + pgvector (HNSW, cosine), `match_chunks` RPC |
| PDF | `unpdf` (serverless PDF.js build), run in the browser |
| PowerPoint | `fflate` (unzip) and a small XML reader, run in the browser |
| Validation | Zod on every model response and every API input |
| Motion | Motion (spring physics for swipeable cards) |
| Tests | Vitest: exporters, admin filter, chunking, de-duplication, prompts, study modes, spaced repetition, gesture physics, vision planning. Playwright: upload to study, in a real browser at phone and desktop size |
| CI | GitHub Actions: lint, type-check, tests and build on every push |
| Hosting | Vercel (free tier) |

## Project structure

```
app/                  Pages (/, /deck/[id], /about) and API routes
  api/generate/       Streaming pipeline endpoint (NDJSON progress events)
  api/decks/[id]/     Read deck; keep it alive while used (touch); edit/delete/regenerate cards (edit-token protected)
components/           UploadBox, DeckView, CardItem, StudyView, ThemeToggle
lib/ai/               Gemini wrapper, pipeline, regenerate, Zod schemas, de-duplication
lib/pdf/              Text extraction, admin-slide filter, chunking
lib/pptx/             PowerPoint text extraction
lib/db/               Supabase data access
lib/limits.ts         Daily limits: per device, per network and overall
lib/export/           Import-text, Anki and CSV exporters
lib/study/            Study logic: memorize rounds, multiple choice, spaced repetition (srs.ts), swipe physics (gesture.ts)
lib/client/           Browser storage: your decks, edit tokens, spaced-repetition progress
lib/og/               Open Graph image layout for link previews
public/sw.js          Service worker for offline study
lib/prompts/          Versioned prompt templates with design notes
lib/example/          Static example deck shown on the homepage
supabase/migrations/  Tables, pgvector index, match_chunks + rate-limit functions, pg_cron cleanup
scripts/              Sample PDF generator, example-deck builder, deck-quality eval
tests/                Vitest unit tests
e2e/                  Playwright browser test, with stand-ins for Supabase and Gemini
```

## Run it locally

Requirements: Node 20+, a free [Gemini API key](https://aistudio.google.com/apikey) and a free [Supabase](https://supabase.com) project.

```bash
git clone https://github.com/moody-rohy/slidecram.git
cd slidecram
npm install
cp .env.example .env.local     # then fill in the values
```

Create the database: in Supabase open **SQL Editor**, paste and run `supabase/migrations/20261201000000_init.sql`, then `20261201000100_cron_cleanup.sql`, then `20261222000000_keep_used_decks.sql`, then `20261223000000_card_importance.sql`. (Or with the Supabase CLI: `npx supabase link --project-ref <ref>` then `npx supabase db push`.)

```bash
npm run dev          # http://localhost:3000
npm test             # unit tests
npm run test:e2e     # browser test: upload, deck, study (run the build first; no keys needed)
npm run lint && npm run typecheck && npm run build
npm run sample-pdf   # regenerate public/sample/intro-to-data-structures.pdf
npm run example      # regenerate the homepage example deck from the sample PDF
npm run eval         # score deck quality on three sample lectures (about 45 Gemini calls)
```

## Privacy

- **PDF and PowerPoint files are never uploaded or stored.** Text is extracted in the browser; only the slide text is sent to the server. (This also sidesteps Vercel's 4.5 MB request limit, so 25 MB decks work.)
- Slide text is sent to the Google Gemini API to generate cards. Extracted chunks, their embeddings and the cards are stored in Supabase and **deleted automatically once unused** (pg_cron daily, plus a cleanup after each new deck). New decks last 90 days; opening a deck or studying it when less than 60 days remain resets it to 90, so a deck in use is never deleted and an unused one goes 60 to 90 days after its last visit.
- No accounts. Page views are counted with Vercel Web Analytics (anonymous, no cookies; the URL hash is stripped so private edit links are never sent). IP addresses and a random device ID (made by the browser, kept in localStorage, sent only when making or combining decks) are only used for the daily limits and are stored as salted SHA-256 hashes, deleted after two days.
- "Your decks" on the homepage is stored in the browser's localStorage only. **Save backup** writes the list, review progress and edit keys to a JSON file, and **Restore from file** adds them on another device. The file is never uploaded, but anyone who has it can edit those decks.
- Share links are view-only. Editing needs a private token that stays in the creator's browser.

## What I learned

<!-- Edit these to be in your own words. -->
- Grounding matters more than prompt wording: letting the model return `null`, and automatically dropping cards that cite slides it never saw, cut invented content far more than adding "don't hallucinate" to the prompt.
- Designing for a free tier changes the architecture: batching concepts per call, retrying on rate limits, falling back across models, and rate limiting were as important as the AI itself.
- Real deployment constraints shape the design: Vercel's 4.5 MB request limit pushed PDF parsing into the browser, which turned out to be better for privacy too.
- Exporters need tests: the `[` and `|` import separators, Anki's tab and HTML handling, and CSV quoting each break imports in different ways.
- Don't depend on one platform: Cram.com shut down while I was building this, so I moved its study modes into SlideCram and kept the exports open (Anki, Quizlet, CSV).

## Author

**Mohamed Dewidar**, Computer Science, Asia Pacific University (APU), Kuala Lumpur, graduating 2028 · [Portfolio](https://moody-rohy.github.io) · [GitHub](https://github.com/moody-rohy)
