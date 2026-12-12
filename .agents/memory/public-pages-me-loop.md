---
name: Public pages and the /me check
description: Why public page headers must not re-ask /me on mount
---
Public pages render a loading state while `/me` loads, then mount the public header, which also asks `/me`. For a signed-out visitor (401) a re-ask on mount flipped the page back to loading and looped forever, flooding the API with `/me` calls and leaving a blank page.

**Why:** found when adding the Security and Podcast pages; the screenshot showed a blank/skeleton page and thousands of 401s.
**How to apply:** any component inside public pages that uses `useGetMe` must pass `retry: false, retryOnMount: false, refetchOnMount: false`, and pages should not hide their header while `/me` is loading.
