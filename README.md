# interview-v2: Yaru AI Idea Interview (DRAFT, not live)

A separate Thai-first page where a visitor chats with an AI interviewer (about 6 questions on interests, skills, time, budget, audience and goals). It then recommends 5 business ideas taken **only** from Yaru's vetted list, with a reason for each pick and a first step to try.

This app is separate from start.yaru.ai. It does not touch the live Replit app, its database or its tracking.

## Run locally

```bash
npm install
npm run dev:mock        # http://localhost:4310 with a scripted MOCK AI (no key, no cost)
```

To use real Claude, put the key in `.env`, which git ignores and which must never be committed:

```bash
cp .env.example .env    # then set ANTHROPIC_API_KEY in .env
node --env-file=.env server.js
npm run sample -- --mock                      # sample transcript with the mock
node --env-file=.env scripts/sample-interview.js   # sample transcript with real Claude (~US$0.15-0.30)
npm test                                       # 17 end-to-end tests against the mock
```

## Thai / English
- A **ไทย | EN** switch sits in the header. Thai is the default. The choice is remembered in the browser, and `?lang=en` opens the page in English.
- The page text switches straight away. During the chat, the AI's next reply follows the new language (a small note says so).
- On the results page, switching keeps the **same 5 ideas in the same order** and rewrites only the reasons and first steps in the other language. That costs one extra ranking call, and switching back is served from cache.
- Each idea has Thai text (`data/source/ideas-th.tsv`) and English text (`data/source/ideas-en.tsv`). Both are drafts written to keep out the sheet's statistics.

## How it works

| Piece | File |
|---|---|
| Idea snapshot: 98 ideas, stable slug IDs, Thai draft titles and summaries | `data/ideas.json` (built by `scripts/snapshot_ideas.py` from `data/source/*.csv` + `ideas-th.tsv`) |
| Interviewer and ranking prompts, JSON schemas, copy-rule checker | `lib/prompts.js` |
| Claude calls (server only) | `lib/claude.js` |
| Rate limits and daily cost/session caps | `lib/limits.js` |
| API and static hosting | `server.js` |
| UI (intro → chat → results) | `public/` |
| Test double for the Claude API | `dev/mock-anthropic.js` |

- **Model:** `claude-opus-5-5` (change it with `CLAUDE_MODEL`). The interviewer runs at effort `low` and the ranking at `medium`. Server-side refusal fallback is on (`fallbacks: "default"`). A refusal shows a polite Thai message.
- **Ideas only from the list:**
  - The ranking uses structured output, and its `id` field is an `enum` of the 98 snapshot IDs, so the model cannot return any other ID.
  - The server then checks again: every ID must be known, there are no duplicates, and the copy rules hold. It retries once with feedback.
  - If the retry still fails, it shows only the valid picks, and only when there are at least 3. Otherwise it shows an error.
- **Copy rules in the output:**
  - The prompt forbids income or savings claims, guarantees, statistics, prices, "ต้นแบบ" and urgency.
  - `copyViolations()` rejects %, ฿/$ amounts, "รายได้ + number", "การันตี/รับประกันผล" and "ต้นแบบ".
  - TAM/SAM and the sheet's statistics are never copied into the snapshot.
- **Key safety:**
  - The key is read only from `ANTHROPIC_API_KEY` (env var or Replit Secret).
  - The browser only talks to `/api/*`. A test checks that no key and no tags appear in the page, the JS or the config.
- **Abuse and cost limits** (all can be changed with env vars):

  | Limit | Default |
  |---|---|
  | Answers per interview | 8 |
  | Answers needed before results | 3 |
  | Characters per message | 500 |
  | Request body size | 8 KB |
  | New sessions per IP per hour | 6 |
  | Messages per IP per hour | 60 |
  | Results requests per IP per hour | 10 |
  | Sessions per day | 300 |
  | Estimated spend per day | US$25 (after that it shows "ระบบเต็มชั่วคราว") |
  | Session lifetime in memory | 30 min |
  | Sessions in memory | 2,000 max |

  Results are computed once per session and then cached.
- **Privacy:**
  - Conversations live only in server memory and are deleted after 30 minutes.
  - There is no database and no transcript logging.
  - The interview itself doesn't ask for a name or contact details. The PDF pop-up asks for an email, which is sent to Circle (see above).
  - Consent is required before starting (the server enforces it too).
- **Estimated cost:** about US$0.15-0.30 per completed interview.
  - The ranking prompt is about 20k tokens because it includes the catalog, and it is prompt-cached.
  - The interview is about 7 short calls.
  - These figures are estimates. They have not been measured with a real key yet.

## Email for PDF (Circle)
- On the results page, **Download my results (PDF)** opens a pop-up: name and email (both required), and a required tick box agreeing to Yaru emails. The PDF then downloads straight away.
- The PDF is built on the server from the cached results (`lib/pdf.js`, PDFKit with Sukhumvit Set). Thai lines are wrapped at word boundaries with `Intl.Segmenter`. No extra AI call.
- The email goes to Circle as a non-member contact with a tag (`lib/circle.js`), in the background with retries. An email already in Circle just gets the tag.
- **Test mode:** without `CIRCLE_API_TOKEN`, nothing is sent to Circle. Leads are written to `dev/test-leads.jsonl` (git-ignored). See `.env.example` for the Circle settings.
- Abuse limits: 10 email submissions per IP per hour, a hidden honeypot field, one Circle add per interview.

## Updating the idea list
1. Export the Sheet as CSV into `data/source/`.
2. Add Thai text in `data/source/ideas-th.tsv` and English text in `data/source/ideas-en.tsv` for any new titles.
3. Run `npm run snapshot`. The script fails if any title is missing Thai or English text.

IDs come from the English title, so renaming an idea changes its ID.

## Not done / needs owner input
See `docs/DECISIONS.md`. No analytics or ad tags are in this build.
