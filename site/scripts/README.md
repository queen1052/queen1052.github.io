# Public pages and AdSense

Keep the approved AdSense tag in `site/index.html`. The production build copies it into new standalone HTML pages in `site/public/` and the built article pages. Do not add another publisher tag by hand.

Keep low-value, utility, or unfinished pages ad-free with `<meta name="adsense" content="off">` in their head. The generated 404 and domain verification files are excluded automatically. When adding a new top-level SPA content route (like the graph), also give it a direct entry in `generateSpaFallback` so it is served with HTTP 200.
