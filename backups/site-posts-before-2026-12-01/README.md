# Archived site posts before 2026-12-01

This directory preserves the original Markdown source files that were in
`site/posts/` before the public publication window began. Files are retained
with their original names, front matter, and article content; no article text
was removed or rewritten.

The site build scans only direct `.md` files in `site/posts/`, so archived
articles are not bundled into the homepage data, article routes, RSS feed, or
sitemap. The build also filters the front-matter `date` field: dates before
2026-12-01 and dates later than the current Seoul calendar date are private.

To restore an article for publication, copy its Markdown file back to
`site/posts/` and give it a valid date on or after the publication boundary.
The date-only front matter uses `Asia/Seoul` for the publication day.
