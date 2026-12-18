import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAutoAds } from './auto-ads.mjs';
import { buildPostRouteShell, buildRedirectRouteShell, dedupePostsBySlug, hasDuplicatePostImage } from './vite-plugin-posts.mjs';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('detects a front matter image repeated in the rendered article body', () => {
  assert.equal(
    hasDuplicatePostImage(
      '/assets/research-charts/example.png',
      '<p>본문</p><img src="/assets/research-charts/example.png" alt="">'
    ),
    true
  );
});

test('allows a body image when front matter has no representative image', () => {
  assert.equal(
    hasDuplicatePostImage(null, '<img src="/assets/research-charts/example.png" alt="">'),
    false
  );
});

test('allows different representative and body images', () => {
  assert.equal(
    hasDuplicatePostImage(
      '/assets/research-charts/hero.png',
      '<img src="/assets/research-charts/chart.svg" alt="">'
    ),
    false
  );
});

test('deduplicates sitemap posts using the newest deterministic lastmod', () => {
  const unique = dedupePostsBySlug([
    { slug: 'same', date: '2026-12-01' },
    { slug: 'other', date: '2026-12-02' },
    { slug: 'same', date: '2026-12-03' },
  ]);
  assert.deepEqual(unique.map(({ slug, date }) => [slug, date]), [
    ['same', '2026-12-03'],
    ['other', '2026-12-02'],
  ]);
});

test('builds a post route shell with post metadata and only existing images', () => {
  const outDir = mkdtempSync(join(tmpdir(), 'post-shell-'));
  writeFileSync(join(outDir, 'assets.png'), 'fixture');
  const html = buildPostRouteShell(
    '<html><head><title>Home</title><meta name="description" content="Home"></head><body></body></html>',
    { slug: 'hello', title: 'Hello & world', excerpt: 'A description', date: '2026-12-18', author: 'Author', image: '/assets.png' },
    outDir,
    'https://example.com'
  );
  assert.match(html, /<title>Hello &amp; world<\/title>/);
  assert.match(html, /rel="canonical" href="https:\/\/example\.com\/post\/hello"/);
  assert.match(html, /property="og:image" content="https:\/\/example\.com\/assets\.png"/);
  assert.match(html, /"headline":"Hello & world"/);
  assert.match(html, /"datePublished":"2026-12-18"/);
});

test('builds a canonical redirect shell for a retired permalink', () => {
  const html = buildRedirectRouteShell(
    { from: 'market-brief-2026-12-08', to: '/post/market-brief-2026-12-09' },
    'https://example.com'
  );
  assert.match(html, /http-equiv="refresh" content="0;url=https:\/\/example\.com\/post\/market-brief-2026-12-09"/);
  assert.match(html, /rel="canonical" href="https:\/\/example\.com\/post\/market-brief-2026-12-09"/);
  assert.match(html, /location\.replace\("https:\/\/example\.com\/post\/market-brief-2026-12-09"\)/);
});

const adTag = '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-123" crossorigin="anonymous"></script>';
const sample = '<html><head><title>Page</title></head><body>Content</body></html>';

test('adds the canonical tag once, inside the head of a new content page', () => {
  const output = applyAutoAds(sample, 'next.html', adTag);
  assert.ok(output.indexOf(adTag) > 0 && output.indexOf(adTag) < output.indexOf('</head>'));
  assert.equal(applyAutoAds(output, 'next.html', adTag), output);
});

test('leaves 404, verification and explicitly ad-free pages unmonetized', () => {
  const tagged = applyAutoAds(sample, 'index.html', adTag);
  assert.ok(!applyAutoAds(tagged, '404.html', adTag).includes(adTag));
  assert.equal(applyAutoAds(sample, 'google783dcb8a0442b30e.html', adTag), sample);
  const noAds = tagged.replace('<head>', '<head><meta name="adsense" content="off">');
  assert.ok(!applyAutoAds(noAds, 'index.html', adTag).includes(adTag));
});
