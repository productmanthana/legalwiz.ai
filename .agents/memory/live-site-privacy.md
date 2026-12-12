---
name: Live site privacy setting
description: Why the published site can show empty loading boxes with no server logs
---
The published app (vakilgenius.com, autoscale) was set to **Private** visibility in Publishing.
With Private, every request first passes Replit's privacy check; a browser without a valid Replit
login for the domain gets 307 redirects on /api calls, so pages show endless skeletons while the
deployment logs show no requests at all. curl from the workspace also gets 307.

**Why:** seen when the user reported "all pages not loading" — deployment logs were empty for the visit.
**How to apply:** when the live site hangs and deployment logs show no matching requests, check
`getDeploymentInfo().visibility` first. The app has its own sign-in and public pages (landing, podcasts),
so it needs Public visibility; changing it is the user's decision in Publishing settings.
