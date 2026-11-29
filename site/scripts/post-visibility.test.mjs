import test from 'node:test';
import assert from 'node:assert/strict';
import { publicPostsForDate, todayInPostTimeZone } from './post-visibility.mjs';

test('publication boundary uses the front matter date and includes the first eligible day', () => {
  const posts = [
    { slug: 'old', date: '2026-11-30' },
    { slug: 'first', date: '2026-12-01' },
    { slug: 'future', date: '2026-12-02' },
    { slug: 'invalid', date: '2026-02-30' },
  ];

  assert.deepEqual(publicPostsForDate(posts, '2026-11-30'), []);
  assert.deepEqual(publicPostsForDate(posts, '2026-12-01').map(({ slug }) => slug), ['first']);
  assert.deepEqual(publicPostsForDate(posts, '2026-12-02').map(({ slug }) => slug), ['first', 'future']);
});

test('the build date follows Seoul calendar time across a UTC date boundary', () => {
  assert.equal(todayInPostTimeZone(new Date('2026-11-30T15:00:00.000Z')), '2026-12-01');
  assert.equal(todayInPostTimeZone(new Date('2026-12-01T14:59:59.999Z')), '2026-12-01');
});
