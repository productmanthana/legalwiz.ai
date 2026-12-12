---
name: Bank statement trust boundary
description: Rules every change to statement reading, totals, mapping or import must keep
---
A statement's own running balance is the only thing that proves its rows. Report "complete" only when the rows tie to the printed balances; otherwise name each gap by page and amount. Never invent a row to make it tie; over-read rows are removed by the balance chain, missed rows are recovered only from another reader or a targeted re-read that restores the arithmetic.

Totals and mapping must come from stored rows computed by code, never typed out by the chat model; mapping must state coverage ("N of N") and list unmapped rows.

**Why:** the user works on Income Tax and Lokayukta matters; a single missed or invented entry changes the figures put before an authority. The original complaint was missed rows in answers and mapping.

**How to apply:** any new reader, model or shortcut goes behind the same balance check; keep page references on every row; hand corrections need a reason and an audit entry; values as read stay in the original-value columns. No external OCR cloud services and no bank-specific templates (user decision).
