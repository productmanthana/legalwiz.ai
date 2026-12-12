---
name: Long document readings
description: Why scanned statement reading must survive restarts and must not hang
---
Reading a scanned statement runs in the API process and takes minutes. A server restart in the middle (including my own workflow restarts while a user is uploading) used to leave the document at "Reading…" forever. Reads left queued/processing are now resumed at start-up, and every model call has a timeout.

**Why:** a real user's 8-page phone-scanned Union Bank statement (pages 1271x1800 pt, 586 rows) sat at "Reading…" for 15+ minutes after a restart. Rendering such poster-size pages at 200 dpi also produced ~7 strips per page read one after another.

**How to apply:** before restarting the API workflow, check for documents with index_status processing; never add a model call without a timeout; cap render width by pixels, not dpi alone. Real statement: tied, 586 rows, about 5.5 minutes for 8 pages.
