---
name: Verifying signed-in screens and browser uploads
description: How to see pages behind login in dev, and why curl is not enough for file uploads
---
Signed-in pages can be checked in dev without the screenshot tool: register a throwaway user through the auth API with curl, then drive headless Chromium (`/repl/tools/bin/chromium`, remote debugging port) with the session cookie set, over `http://localhost:80`. Complete onboarding for that user first or every route shows the workspace picker. Delete the throwaway user and case afterwards.

Browser file uploads must be tested in a real browser, not only with curl. **Why:** an upload to the storage service passed with curl but failed in every browser with "Failed to fetch", because the request carried cookies and the storage service answers with a wildcard allowed origin.

**How to apply:** after touching upload code, run one upload through the headless browser (CDP `DOM.setFileInputFiles`).
