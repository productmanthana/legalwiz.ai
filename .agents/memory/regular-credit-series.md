---
name: Salary / regular credit series
description: Why salary questions need series detection in code, not keyword search
---
Salary into a scanned statement mostly arrives with no payer name: cheque clearing ("BY INST ... MICR OUT"), IMPS codes, transfer refs, or NEFT under another person's name. Keyword search finds only the few named credits; the model then under-reports.
**Why:** In the Parvatemma demo, keyword search found 13 credits (₹55,983); the employer's own reply showed 29 statement credits (₹1,27,735) plus 3 EPF credits. The code series finder reproduces 29 / ₹1,27,735 exactly.
**How to apply:** Keep salary/regular-income detection in code (named anchors → unnamed credits of similar size, no gap over ~100 days, drop same-day reversals). Channel words (imps/neft) are not payer names. Bank codes like "ubin" must be in the code-word list or IMPS rows look named.
