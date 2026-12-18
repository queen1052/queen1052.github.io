// @ts-check
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'fs';
import { resolve, join, basename } from 'path';
import matter from 'gray-matter';
import { marked } from 'marked';
import sanitizeHtml from 'sanitize-html';
import { publicPostsForDate } from './post-visibility.mjs';
import { addAutoAdsToOutput } from './auto-ads.mjs';

/**
 * Vite plugin that:
 * 1. buildStart: Scans posts/*.md → validates front-matter → parses markdown →
 *    writes src/generated/posts.json
 * 2. writeBundle: Generates dist/sitemap.xml, dist/feed.xml (RSS), and dist/404.html
 *
 * @param {object} [options]
 * @param {string} [options.postsDir] - Absolute path to the posts directory
 * @param {string} [options.generatedDir] - Absolute path to src/generated/
 * @param {string} [options.siteUrl] - Canonical site URL (no trailing slash)
 * @returns {import('vite').Plugin}
 */
export function postsPlugin(options = {}) {
  /** @type {string} */
  let root;
  /** @type {Array<import('./src/app/data/types.js').BlogPost>} */
  let posts = [];
  /** @type {Array<{from: string, to: string}>} */
  let redirects = [];

  return {
    name: 'vite-plugin-posts',

    configResolved(config) {
      root = config.root;
    },

    buildStart() {
      const postsDir = options.postsDir ?? join(root, 'posts');
      const generatedDir = options.generatedDir ?? join(root, 'src', 'generated');
      const siteUrl = options.siteUrl ?? 'https://queen1052.github.io';

      // Ensure the generated directory exists
      mkdirSync(generatedDir, { recursive: true });

      let files;
      try {
        files = readdirSync(postsDir).filter((f) => f.endsWith('.md'));
      } catch {
        // If the posts directory doesn't exist, write an empty array and continue
        writeFileSync(join(generatedDir, 'posts.json'), JSON.stringify([]), 'utf-8');
        console.warn('[vite-plugin-posts] posts/ directory not found — no posts generated');
        return;
      }

      /** @type {Array<import('./src/app/data/types.js').BlogPost>} */
      const parsedPosts = [];
      const parsedRedirects = [];

      for (const file of files) {
        const filePath = join(postsDir, file);

        // Filename must match YYYY-MM-DD-slug.md
        const nameMatch = basename(file, '.md').match(/^(\d{4}-\d{2}-\d{2})-(.+)$/);
        if (!nameMatch) {
          console.warn(`[vite-plugin-posts] Skipping "${file}" — filename must be YYYY-MM-DD-slug.md`);
          continue;
        }
        const [, fileDate, baseSlug] = nameMatch;

        const raw = readFileSync(filePath, 'utf-8');
        let data;
        let content;
        try {
          const parsed = matter(raw);
          data = parsed.data;
          content = parsed.content;
        } catch (err) {
          console.warn(`[vite-plugin-posts] Skipping "${file}" — front-matter parse error: ${err}`);
          continue;
        }

        // Validate required front-matter fields
        const requiredFields = ['title', 'date', 'category'];
        const missing = requiredFields.filter((f) => !data[f]);
        if (missing.length > 0) {
          console.warn(
            `[vite-plugin-posts] Skipping "${file}" — missing required fields: ${missing.join(', ')}`
          );
          continue;
        }

        const marketBrief = baseSlug === 'market-brief' && data.marketBrief === true;
        const slug = data.slug ? String(data.slug) : (marketBrief ? `market-brief-${fileDate}` : baseSlug);
        if (data.redirectTo) {
          parsedRedirects.push({ from: slug, to: String(data.redirectTo) });
          continue;
        }

        // Convert markdown to HTML
        marked.setOptions({ gfm: true });
        const rawHtml = /** @type {string} */ (marked.parse(content));

        // Sanitize — allow common HTML tags produced by Markdown
        const contentHtml = sanitizeHtml(rawHtml, {
          allowedTags: sanitizeHtml.defaults.allowedTags.concat([
            'div', 'img', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
          ]),
          allowedAttributes: {
            ...sanitizeHtml.defaults.allowedAttributes,
            img: ['src', 'alt', 'title', 'width', 'height'],
            div: ['class'],
            a: ['href', 'name', 'target', 'rel'],
            code: ['class'],
            pre: ['class'],
          },
        });

        if (hasDuplicatePostImage(data.image, contentHtml)) {
          throw new Error(
            `[vite-plugin-posts] Duplicate image path in front matter and body: ${file}`
          );
        }

        parsedPosts.push({
          id: slug,
          slug,
          title: String(data.title),
          date: String(data.date),
          category: String(data.category),
          tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
          excerpt: data.excerpt ? String(data.excerpt) : '',
          author: data.author ? String(data.author) : '작성자',
          readTime: data.readTime ? String(data.readTime) : '5분',
          image: data.image ? String(data.image) : null,
          ...(marketBrief ? { marketBriefDate: fileDate } : {}),
          contentHtml,
        });
      }

      // Archive older material in the repository; only posts within the
      // publication window enter any generated public surface.
      const visiblePosts = publicPostsForDate(parsedPosts);

      // Sort by date descending (newest first)
      visiblePosts.sort((a, b) => b.date.localeCompare(a.date));

      posts = visiblePosts;
      redirects = parsedRedirects;

      const outputPath = join(generatedDir, 'posts.json');
      writeFileSync(outputPath, JSON.stringify(posts, null, 2), 'utf-8');
      console.log(`[vite-plugin-posts] Generated ${posts.length} posts → ${outputPath}`);

      // Expose siteUrl for writeBundle
      this._siteUrl = siteUrl;
    },

    writeBundle(outputOptions) {
      const outDir = outputOptions.dir ?? join(root, 'dist');
      const siteUrl = this._siteUrl ?? 'https://queen1052.github.io';

      generateSitemap(posts, outDir, siteUrl);
      generateFeed(posts, outDir, siteUrl);
      generateSpaFallback(outDir, posts, siteUrl, redirects);
      addAutoAdsToOutput(outDir);
    },
  };
}

/**
 * A post image belongs in either front matter or the article body, not both.
 * The body is checked after Markdown parsing and sanitization so this matches
 * the DOM that PostDetail renders.
 *
 * @param {unknown} frontMatterImage
 * @param {string} contentHtml
 * @returns {boolean}
 */
export function hasDuplicatePostImage(frontMatterImage, contentHtml) {
  if (!frontMatterImage || typeof contentHtml !== 'string') return false;
  const bodyImages = [...contentHtml.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["']/gi)];
  return bodyImages.some(([, src]) => src === String(frontMatterImage));
}

/**
 * @param {Array} posts
 * @param {string} outDir
 * @param {string} siteUrl
 */
function generateSitemap(posts, outDir, siteUrl) {
  const uniquePosts = dedupePostsBySlug(posts);
  const urls = [
    `  <url><loc>${siteUrl}/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>`,
    `  <url><loc>${siteUrl}/afterwork-court/</loc></url>`,
    `  <url><loc>${siteUrl}/afterwork-court/02/</loc></url>`,
    ...uniquePosts.map(
      (p) =>
        `  <url><loc>${siteUrl}/post/${p.slug}</loc><lastmod>${p.date}</lastmod><changefreq>monthly</changefreq><priority>0.8</priority></url>`
    ),
  ].join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>`;

  writeFileSync(join(outDir, 'sitemap.xml'), xml, 'utf-8');
  console.log(`[vite-plugin-posts] sitemap.xml written`);
}

/**
 * Keep one deterministic sitemap entry per public permalink. If duplicate
 * source files produce the same slug, the newest post date is representative.
 * The existing order is retained for equal dates, so the result is stable.
 *
 * @param {Array} posts
 * @returns {Array}
 */
export function dedupePostsBySlug(posts) {
  const unique = new Map();
  for (const post of posts) {
    const current = unique.get(post.slug);
    if (!current || String(post.date).localeCompare(String(current.date)) > 0) {
      unique.set(post.slug, post);
    }
  }
  return [...unique.values()];
}

/**
 * @param {Array} posts
 * @param {string} outDir
 * @param {string} siteUrl
 */
function generateFeed(posts, outDir, siteUrl) {
  const escapeXml = (str) =>
    String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const items = posts
    .slice(0, 20)
    .map(
      (p) => `  <item>
    <title>${escapeXml(p.title)}</title>
    <link>${siteUrl}/post/${p.slug}</link>
    <guid isPermaLink="true">${siteUrl}/post/${p.slug}</guid>
    <pubDate>${new Date(p.date).toUTCString()}</pubDate>
    <description>${escapeXml(p.excerpt)}</description>
    <category>${escapeXml(p.category)}</category>
  </item>`
    )
    .join('\n');

  const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>queen1052 블로그</title>
    <link>${siteUrl}</link>
    <description>개발 이야기와 기술 트렌드</description>
    <language>ko</language>
    <atom:link href="${siteUrl}/feed.xml" rel="self" type="application/rss+xml"/>
${items}
  </channel>
</rss>`;

  writeFileSync(join(outDir, 'feed.xml'), rss, 'utf-8');
  console.log(`[vite-plugin-posts] feed.xml written`);
}

/**
 * Copies the built SPA entry to 404.html and each post permalink directory.
 * The directory index keeps direct GitHub Pages requests at HTTP 200 while
 * the client-side router selects the requested post.
 *
 * @param {string} outDir
 */
function generateSpaFallback(outDir, posts, siteUrl, redirects = []) {
  const indexHtml = readFileSync(join(outDir, 'index.html'), 'utf-8');
  writeFileSync(join(outDir, '404.html'), indexHtml, 'utf-8');
  const graphDir = join(outDir, 'graph');
  mkdirSync(graphDir, { recursive: true });
  writeFileSync(join(graphDir, 'index.html'), indexHtml, 'utf-8');
  for (const post of dedupePostsBySlug(posts)) {
    const postDir = join(outDir, 'post', post.slug);
    mkdirSync(postDir, { recursive: true });
    writeFileSync(join(postDir, 'index.html'), buildPostRouteShell(indexHtml, post, outDir, siteUrl), 'utf-8');
  }
  for (const redirect of redirects) {
    const route = join(outDir, 'post', redirect.from);
    mkdirSync(route, { recursive: true });
    writeFileSync(join(route, 'index.html'), buildRedirectRouteShell(redirect, siteUrl), 'utf-8');
  }
  console.log('[vite-plugin-posts] 404.html written');
}

/**
 * Add crawlable, post-specific metadata while retaining the SPA entry script.
 * Images are advertised only when their local public asset exists in dist.
 *
 * @param {string} indexHtml
 * @param {object} post
 * @param {string} outDir
 * @param {string} siteUrl
 * @returns {string}
 */
export function buildPostRouteShell(indexHtml, post, outDir, siteUrl) {
  const description = post.excerpt || post.title;
  const canonical = `${siteUrl}/post/${post.slug}`;
  const escapeHtml = (value) => String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
  const meta = [
    `<title>${escapeHtml(post.title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
    `<link rel="canonical" href="${escapeHtml(canonical)}" />`,
    `<meta property="og:title" content="${escapeHtml(post.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:url" content="${escapeHtml(canonical)}" />`,
    '<meta property="og:type" content="article" />',
  ];
  const imagePath = post.image ? String(post.image).replace(/^\/+/, '') : '';
  if (imagePath && existsSync(join(outDir, imagePath))) {
    meta.push(`<meta property="og:image" content="${escapeHtml(new URL(post.image, `${siteUrl}/`).href)}" />`);
  }
  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description,
    datePublished: post.date,
    author: { '@type': 'Person', name: post.author },
    mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
  }).replace(/</g, '\\u003c');
  meta.push(`<script type="application/ld+json">${jsonLd}</script>`);

  return indexHtml
    .replace(/<title>[\s\S]*?<\/title>/i, meta.shift())
    .replace(/<meta\s+name=["']description["'][^>]*>/i, meta.shift())
    .replace(/<\/head>/i, `    ${meta.join('\n    ')}\n  </head>`);
}

/**
 * Generate a static redirect for a retired permalink. GitHub Pages cannot
 * emit an HTTP 301 from the repository, so pair a meta refresh with a
 * canonical link and a small JS fallback.
 *
 * @param {{from: string, to: string}} redirect
 * @param {string} siteUrl
 * @returns {string}
 */
export function buildRedirectRouteShell(redirect, siteUrl) {
  const target = new URL(redirect.to, `${siteUrl}/`).href;
  const escapeHtml = (value) => String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
  return `<!doctype html><html lang="ko"><head><meta charset="UTF-8"><meta http-equiv="refresh" content="0;url=${escapeHtml(target)}"><link rel="canonical" href="${escapeHtml(target)}"><title>이동 중</title></head><body><p>정본 글로 이동합니다. <a href="${escapeHtml(target)}">계속하기</a></p><script>location.replace(${JSON.stringify(target)});</script></body></html>`;
}
