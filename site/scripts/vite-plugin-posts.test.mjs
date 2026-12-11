import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAutoAds } from './auto-ads.mjs';
import { hasDuplicatePostImage } from './vite-plugin-posts.mjs';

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
