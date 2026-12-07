# FINTRACE

Financial investigation and legal intelligence workspace for Karnataka Lokayukta disproportionate-assets (DA) cases (Income Tax scrutiny planned), used by accused persons, advocates, CAs and investigating officers.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string
- Authentication is built in: register a username and password at `/sign-up`, then use `/sign-in`. No Clerk keys or external auth service are needed.
- Passwords use salted scrypt hashes; seven-day sessions use random tokens in HttpOnly, SameSite=Lax cookies (Secure over HTTPS). Only token hashes are stored in PostgreSQL. Sign-in and registration are rate-limited per server; use a shared limiter store before scaling to multiple API instances.
- Apply the additive authentication schema with `pnpm --filter @workspace/db run push` before starting the updated API. This preserves users and cases, makes the legacy Clerk ID optional, and adds username/password fields, sessions and share recipients.
- Existing Clerk accounts are not automatically linked to new registrations. Their rows, case ownership and legacy email shares remain intact; an administrator must securely assign credentials to those existing user IDs before they can sign in. Never claim existing cases by entering an email on a public form.
- Username accounts do not assert an email address. Share a case with an existing registered username; the share is bound to the recipient's user ID. Password reset and email verification are not implemented.
- Run authentication integration tests against a separate, empty PostgreSQL database: push the schema there using `DATABASE_URL`, then run `TEST_DATABASE_URL=... pnpm --filter @workspace/api-server test`. Never use a live database for tests.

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
- `artifacts/api-server/src/lib/` — engines: `statementImport`, `classify`, `reconcile`, `schedules` (I&E, DA A/B/C/D, blind spots), `reports` (xlsx/pdf/docx), `ai`, `demo`, `access`, `audit`
- `artifacts/api-server/src/routes/` — one router per area, all behind `requireUser` except `/healthz`
- `artifacts/fintrace/src/` — React frontend (pages per case tab, shared components)

## Architecture decisions

- The app never decides guilt; AI output is a suggestion until a user approves it; only approved categories feed schedules.
- Imported transaction values are kept in `orig*` columns; corrections require a reason and are audited. `audit_logs` is append-only with no FK to cases.
- Access = case owner, or a `case_shares` row bound to the recipient user ID (editor / reviewer / investigator). Legacy email shares apply only to emails already stored on existing accounts, not new username registrations.
- Legal references are seeded unverified with no invented citations/dates; AI may cite only verified, case-linked references.
- PDF statements return "unsupported" (no OCR); import accepts CSV text or base64 xlsx.

## Product

Cases, bank accounts & statement import, transaction ledger with rule suggestions, reconciliation matching, income/expenditure, DA working, assets/liabilities/family, investigation queries with response approval and assessments, documents (App Storage + SHA-256), legal library, AI assistant, report exports, audit trail, labelled demo case.

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Zod body schemas must not coerce dates (DB uses date strings); orval zod config has `useDates: false` and body coerce only `bigint`.
- Do not zod-parse responses on the server.
- `pdfkit`, `fontkit`, `exceljs` are esbuild externals (pdfkit reads data files at runtime).

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
