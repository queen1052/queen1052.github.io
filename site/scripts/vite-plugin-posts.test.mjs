import test from 'node:test';
import assert from 'node:assert/strict';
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
