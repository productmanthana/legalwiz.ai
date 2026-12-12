---
name: Streaming answers in production
description: Why the AI answer stream is sent as text/event-stream with padding
---
In the published app the AI answer arrived all at once (stuck on the first status) even though it streamed fine in the preview. The production proxy holds back non-event-stream replies.

**Why:** user reported "online streaming not working" on the live site while dev curl showed word-by-word deltas.
**How to apply:** keep the stream helper sending `Content-Type: text/event-stream`, `no-transform`, an initial ~2 KB blank padding line and pings. Production is behind a private shield, so it cannot be curl-tested from the workspace; ask the user to check after publishing.
