---
name: Judgment verification against Indian Kanoon
description: How judgments named by AI (esp. from web search) must be checked before shown as real
---
Judgments named in AI answers are checked in code against Indian Kanoon; general (no-case) questions search Indian Kanoon first and the web only for the latest orders.
**Why:** the user raised the Supreme Court's warning about fake case data online (Dec 2026) and chose "Indian Kanoon first, internet only for latest". In testing, matching by case name alone verified the wrong judgment (a 2025 "Satish Kumar v. State" for a reported Dec 2026 bail order).
**How to apply:** never mark a judgment verified on name alone when a date is given — the decision date must match (±3 days). Unverified ones get a warning and no "Judgment copy" link. Bump the legal-chat answer cache key when the answer format changes.

Indian Kanoon search quirks found while building the check (Dec 2026):
- A full case-name query ranks badly; search with `title:<first party>` + `sortby:mostrecent`.
- Supreme Court daily orders ("Supreme Court - Daily Orders") are NOT under `doctypes:supremecourt`; check the court on the result's docsource instead of filtering.
- Streams through the Replit proxy need a periodic ping line or long silent AI steps can end in "Failed to fetch".
