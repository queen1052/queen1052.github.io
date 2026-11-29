export const FIRST_PUBLIC_POST_DATE = '2026-12-01';
export const POST_TIME_ZONE = 'Asia/Seoul';

/**
 * Return today's calendar date in the timezone used for the blog's date-only
 * front matter. This avoids UTC build hosts publishing a post a day early or late.
 */
export function todayInPostTimeZone(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: POST_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function isDateOnly(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

/** Filter date-only post front matter at build time for every public output. */
export function publicPostsForDate(posts, today = todayInPostTimeZone()) {
  return posts.filter(({ date }) => {
    const postDate = String(date);
    return isDateOnly(postDate) && postDate >= FIRST_PUBLIC_POST_DATE && postDate <= today;
  });
}
