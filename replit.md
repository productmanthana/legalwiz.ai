# FINTRACE

Financial investigation and legal intelligence workspace for Karnataka Lokayukta disproportionate-assets (DA) cases and Income Tax scrutiny, used by accused persons, advocates, CAs and investigating officers.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port from `PORT`; 8080 in the Replit workflow)
- `pnpm --filter @workspace/api-server run test` — unit tests for the statement readers, balance check and mapping coverage (vitest, synthetic statements)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/api-spec/openapi.yaml` — API contract (source of truth); run codegen after edits
- `lib/db/src/schema/` — Drizzle tables (users, cases, finance, investigation)
- `artifacts/api-server/src/lib/` — engines: `statementImport`, statement pipeline (`statementReaders`, `statementCheck`, `statementStore`, `statementMapping`), `classify`, `reconcile`, `schedules` (I&E, DA A/B/C/D, blind spots), `incomeTax` (bank credits vs ITR, AIS/26AS vs ITR per head; pure `compareIncomeTax`), `reports` (xlsx/pdf/docx), `ai`, `demo`, `access`, `audit`
- `artifacts/api-server/src/routes/` — one router per area, all behind `requireUser` except `/healthz`
- `artifacts/fintrace/src/` — React frontend (pages per case tab, shared components)

## Architecture decisions

- The app never decides guilt; AI output is a suggestion until a user approves it; only approved categories feed schedules.
- Imported transaction values are kept in `orig*` columns; corrections require a reason and are audited. `audit_logs` is append-only with no FK to cases.
- Access = case owner, or a `case_shares` row matched by lowercased email (editor / reviewer / investigator), or firm admin of the owner's firm (editor). Email shares work across firms (client → outside advocate).
- Multi-tenant firms (`firms` table, `users.firm_id`): signing up opens a new firm with the signer as firm admin. The super admin (`users.is_super_admin`, seeded for Dr Sampath and Sanjay K; their seed password is applied once per account, marked by an audit line) creates firms + their first admin, adds users with passwords, suspends firms. Firm admins manage their own firm's users and logo. Switched-off users and suspended firms cannot sign in (super admins never blocked). Logo is stored in App Storage and served at `/api/firms/:id/logo`. Accounts from before firms existed were each given their own firm at start-up (`ensureFirms`).
- Legal references are seeded unverified with no invented citations/dates; AI may cite only verified, case-linked references.
- Bank statements are turned into rows first, proved against their own arithmetic, stored, and only then totalled or mapped:
  - Readers: Excel/CSV sheets and text-layer PDF pages are read by code (`lib/statementReaders`, no AI; PDF amounts are assigned to columns by word position). Scanned pages are read by two vision models from different makers (`lib/vision`: OpenAI reader + Gemini second reader); a code-read table that fails the balance check falls back to the vision path.
  - Check (`lib/statementCheck`): the two readings are merged by union and the printed running balance decides which rows are real. Each break gets one targeted re-read that is accepted only if it restores the arithmetic. A missing row is never invented; a statement is reported complete only when it ties, otherwise each gap is named with page and amount.
  - Store (`lib/statementStore`): rows live in `statement_rows` (values as read kept in `orig_*`, hand corrections need a reason and are audited), the per-document result in `statement_tallies`. The row table is also kept in page text so document search finds it. Re-reading a document replaces its rows, including hand corrections.
  - Sending rows to a bank account skips rows already sent and entries the account already holds (same dedupe key, or same date + amount + balance after); each transaction keeps `source_document_id` / `source_page`. The Accounts tab imports PDF and image statements through this path (`importToAccountId` on document creation); CSV/Excel import there is unchanged.
  - Mapping (`lib/statementMapping`): all rows are classified in batches, code verifies every row got a result and retries the rest; results are suggestions only. Rows whose purpose is not evident stay unmapped and are listed, never dropped.
- Document search: every uploaded document is read in the background (`lib/documentExtract` → `lib/documentIndex`) and stored as page-level passages in Weaviate (`lib/weaviate`, v3 gRPC client). One collection `FintraceDocumentChunk`, multi-tenant with **one tenant per case** (`case_<id>`), vectorised in Weaviate Cloud (`text2vec-weaviate`). The AI assistant does a hybrid search in the case tenant and cites document + page.
- Deleting a document is permanent (user's instruction): it removes the document and its earlier versions, the stored file (unless another document shares it), its Weaviate passages, statement rows/tally, account rows sent from it (and matches using them) and every `document_ids` reference. Only an audit line remains. Refused while the document is being read.
- Extraction routing: txt/csv/json/unknown-text → direct; xlsx/xls/ods → one page per sheet; docx without images → direct (mammoth); PDF → per page `pdftotext`, and pages that are scanned (<40 chars) or carry an image ≥300×200 px are rendered (`pdftoppm`) and read by the vision model (scanned pages: read as overlapping horizontal strips at 200 dpi into transcribed text + structured transaction rows, rows checked against the printed running balance — wrong debit/credit columns corrected, repeats dropped, the rest flagged “check original”, with one 300 dpi re-read for pages that fail; mixed pages: visual-only); docx with images, doc/rtf/odt/ppt(x) → LibreOffice → PDF path; images → vision OCR.

## Product

Cases, bank accounts & statement import, transaction ledger with rule suggestions, reconciliation matching, income/expenditure, DA working, Income Tax scrutiny (tax-record figures + year-wise comparison), assets/liabilities/family, investigation queries with response approval and assessments, documents (App Storage + SHA-256), legal library, AI assistant, report exports, audit trail, labelled demo case.

## Podcasts, Security page, home feed

- Podcasts live inside the app (user's instruction: no separate site). Public `/podcasts` and `/podcasts/:slug`; super admins manage at `/admin/podcasts`. Each episode comes from a YouTube link or an uploaded audio/video file (streamed with byte ranges). Audio + poster (cover) are merged in the background by ffmpeg into a 1280×720 MP4 (`lib/podcastVideo.ts`); the original audio is kept in `audio_path` so the video is remade when the poster changes, and removing the poster reverts to the audio. Admins can download the file at `/api/admin/podcasts/:id/download`. Likes and comments need no sign-in: an anonymous `vg_visitor` cookie plus a salted IP hash; comments appear at once and are rate-limited, and super admins can hide, pin, reply to or delete them. Share links point to `/api/share/podcast/:slug`, a server page with OG tags that redirects, because WhatsApp, LinkedIn and X do not run JavaScript. `/api/sitemap.xml` lists the public pages.
- `/security` is public (plain-word list of protections); when signed in it also shows devices, sign out others, change password (signs out other devices) and recent sign-in attempts. Sign-in locks an account after 8 failures in 15 min; per-IP limits on sign-in and sign-up; helmet headers. Keep the page text true to what the code does.
- Home "Latest judgments & news" feed (`lib/latestFeed.ts`): waits at most 2.5 s for an AI summary, each court is fetched independently, the last good feed is reused on failure, and the client retries once and offers "Try again".

- Janata Kanoon News (public, no sign-in): `/news`, `/news/court/:key`, `/news/topic/:topic`, `/news/search?q=`, `/news/:slug`. Stories live in `news_stories`; the news desk (`lib/newsDesk.ts`) takes the latest Supreme Court + 12 High Court judgments from Indian Kanoon and has the AI write a facts-only report (private persons not named), one per judgment, max `NEWS_DAILY_CAP` (default 60) a day. It runs every 6 h in production only; super admins see "Write new stories now" on `/news` and Pin / Hide on each story. Judgments judged not reportable, and companion matters whose headline repeats a recent story from the same court, go to `news_skipped` so they are not paid for again. Signed-out visitors to `/` see the news home (user's choice); the old landing page is at `/about`; signed-in users still go to the dashboard. Pages use the vakilgenius-news design system, scoped to the `.vg-news` wrapper via its generated `scoped.css`, so the rest of the app keeps its own theme. Each story also has point-wise views in `news_stories.brief` (key takeaways, quick read, for lawyers, in simple words, sections & law, full story; reader's choice remembered); precedents are kept only if their names appear in the judgment text; stories without views get them on the next desk run. Photos are representative, in `public/images/news/`; the AI picks one of the subject scenes listed in `PHOTO_SCENES` (newsDesk) for each story — a new photo needs both the file and an entry there. Share links: `/api/share/news/:slug`; stories are in the sitemap.
- User declaration: after onboarding every user signs a one-page declaration (tick + typed name) before any app page opens (`MeGate` in `App.tsx`). The exact text, its SHA-256, IP, browser and time are stored in `user_declarations`; signed PDFs at `/api/declaration/pdf` (own) and `/admin/declarations` (super admin). Changing the text → bump `DECLARATION_VERSION` in `lib/declaration.ts`, and everyone signs again.

## Practice tools (concept-note features)

- Per case (non-investigation workspace): **Hearings & Dates** tab (`case_hearings` diary + `case_limitations` saved last dates) and **Hearing Prep** tab (AI hearing brief with likely Bench questions, mock court where the AI is the judge, client update in 12 languages with WhatsApp share). Saved AI outputs live in `case_prep` (kind brief | mock | client_update). Routes in `routes/practice.ts`; case material for prompts in `lib/caseBrief.ts`.
- The latest hearing's next date and open limitation dates appear in the dashboard "Upcoming hearings & deadlines".
- `/tools` (Law Tools): limitation calculator (rule table in `fintrace/src/lib/practice.ts`), IPC/CrPC/Evidence Act → BNS/BNSS/BSA finder (curated table `lib/criminal-law-map.ts`; add only sections you are sure of), bench analytics (`/api/bench-analytics`, Indian Kanoon `author:` search, counts only).
- Drafting from plain words: users seldom open the "Draft a document" picker, so the server detects the paper from the typed request (`detectDraftIntent` in `lib/draftLibrary.ts`; everyday phrases, Indian-language words in Roman letters and Act-tied section numbers per type in `lib/draftSynonyms.ts`, tests in `__tests__/draftDetect.test.ts`). Plain questions ("what is…", "how to…") stay answers. Add new synonyms to the test list when a request is missed.
- Fill-in table: under any answer that still has `[to be inserted: …]` blanks, `components/draft-fill-table.tsx` merges blanks that mean the same fact (name, parentage, age, address, FIR, dates… — named from the label or the words before an unlabelled blank) into one box, and hides narrative/unnamed blanks under "optional"; the drafting prompt (`BLANK_RULE`) asks for few, short, consistently labelled blanks; "Put into the document" saves the filled text as the answer (case: PATCH message; general: chat state). Draft document view keeps the AI's own court line + case number + parties (up to the `# TITLE`) as the cause title.
- Voice: mic button in the assistant composer (browser speech recognition, Indian locales) and "Listen" on answers (browser speech synthesis). Not supported in every browser; the mic button hides itself when unavailable.

## User preferences

- AI answers in English must be Indian English (`INDIAN_ENGLISH` in `lib/ai.ts`, appended to every prompt).
- Never mention "web" or "internet" searching in the app; say "searching Janata Kanoon".
- No "Load demo" buttons or demo wording on screens.
- Legal notices: `/terms` (disclaimer, terms, comment rules, DPDP privacy notice, IT Rules Grievance Officer — set in `lib/legal-contact.ts`), a once-per-browser Bar Council of India notice on public pages, and short "for information only" lines on podcasts, comments, the feed, the assistant and sign-up. AI prompts carry victim-identity / respect-for-courts safeguards (`lib/ai.ts`).

## Gotchas

- Zod body schemas must not coerce dates (DB uses date strings); orval zod config has `useDates: false` and body coerce only `bigint`.
- Do not zod-parse responses on the server.
- Auth is built-in email + password (no Clerk): `lib/auth.ts` hashes with scrypt and keeps sessions in the `sessions` table (only a SHA-256 of the `fintrace_session` HttpOnly cookie token is stored). `/api/auth/*` is mounted before `requireUser`. Existing databases still have `users.clerk_user_id`; drizzle push asks interactively whether `password_hash` is a rename, so drop that column first (or answer "create column").
- `pdfkit`, `fontkit`, `exceljs`, `weaviate-client` are esbuild externals (pdfkit reads data files at runtime).
- Document indexing env: `WEAVIATE_URL` (scheme optional), `WEAVIATE_API_KEY`; vision via `AI_INTEGRATIONS_OPENAI_*` or `OPENAI_API_KEY` (`VISION_MODEL` default `gpt-4o` for mixed pages, `SCAN_VISION_MODEL` default `gpt-5.6-terra` for scanned pages — gpt-4o garbles dense statement tables, `MAX_VISION_PAGES_PER_DOCUMENT` default 500). Without Weaviate, documents stay `not_indexed`; without a vision key, scanned/image pages index only their text layer and the document records a warning.
- System binaries needed on the API host: `poppler-utils` (pdftotext, pdfimages, pdftoppm) and, for Word-with-images/other office formats, LibreOffice (`soffice`).
- File storage: Replit App Storage by default. Outside Replit (Docker/sandbox) set `LOCAL_OBJECT_DIR` (e.g. a mounted volume); uploads then PUT to `/api/storage/local-uploads/:uuid` (signed-in, 50 MB cap) and are stored on disk (`lib/localObjectStorage.ts`). Unset = original Replit behaviour.
- New `documents.index_*` columns, the `statement_rows` / `statement_tallies` tables and the `transactions.source_document_id` / `source_page` / `bank_statements.document_id` columns need `pnpm --filter @workspace/db run push`.
- Document reading runs inside the API process. At start-up, documents left `queued`/`processing` by a restart or release are read again from the beginning. Each model call times out after `VISION_CALL_TIMEOUT_MS` (default 240 s); `VISION_STRIP_CONCURRENCY` (default 6) caps parallel strip calls per reader. Very large pages are rendered no wider than 2400 px (3300 px on re-reads). Progress is kept in `documents.index_progress` and shown on the "Reading…" badge.
- Second scan reader env: `AI_INTEGRATIONS_GEMINI_BASE_URL` + `AI_INTEGRATIONS_GEMINI_API_KEY` in Replit, or `GEMINI_API_KEY` elsewhere; `SECOND_READER_MODEL` (default `gemini-4-neon`), `MAX_STATEMENT_REREAD_PAGES` (default 12). Without it scans are read by one reader and the document records a warning.
- App Storage: `@google-cloud/storage` needs a non-empty `projectId` for the Replit sidecar credentials, and the browser must PUT to the signed upload URL without cookies (`credentials: "same-origin"`); the storage service answers `Access-Control-Allow-Origin: *`, which browsers reject for credentialed requests.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
- AI Assistant totals: the model never adds numbers itself; it calls tools (`lib/assistantTools.ts`) through the OpenAI Responses API (chat completions rejects tools for the reasoning model): `sum_statement_rows` totals stored statement rows (`statement_rows`, falling back to tables in page text for documents not yet re-read), `map_statement_rows` runs the complete mapping and returns coverage counts plus a code-built table placed by marker, `add_numbers` sums any other itemised figures. Answers state whether the statement tied. Re-read existing documents from the Documents tab to get stored rows.
