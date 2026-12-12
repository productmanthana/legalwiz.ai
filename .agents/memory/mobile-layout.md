---
name: Mobile layout rules
description: What made pages overflow on phones and how to check every page at 360/320 px
---
- Any `grid` without a base `grid-cols-*` (only `lg:grid-cols-…`) sizes its single column to min-content, so one wide child pushes the whole page past the phone width. Always give a base `grid-cols-1`.
- Tables must sit inside an `overflow-x-auto` wrapper; action button rows need `flex-wrap`.
- Public header hides its links below `sm`; the phone link row under it is the only way to Podcasts/Security on phones — keep it.

**Why:** the user reported that many people use the site on phones and pages did not fit.
**How to apply:** after UI changes, drive headless Chromium (CDP, `Emulation.setDeviceMetricsOverride` mobile, widths 360 and 320) over all routes and flag elements whose right edge passes the viewport width without a scrolling ancestor.
