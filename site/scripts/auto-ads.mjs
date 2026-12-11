// Apply the already approved publisher tag only to public content pages.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const autoAdTag = /<script\b[^>]*\bsrc=["']https:\/\/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js(?:\?[^"']*)?["'][^>]*>\s*<\/script>/gi;

export function applyAutoAds(html, filename, tag) {
  const reserved = /^(?:403|404|410|500|(?:google|naver)[a-f\d]+)\.html$/i.test(basename(filename));
  const noAds = /<meta\s+name=["']adsense["']\s+content=["']off["']\s*\/?>/i.test(html);
  if (reserved || noAds) return html.replace(autoAdTag, '');
  if (!/<\/head\s*>/i.test(html) || !/<body\b/i.test(html)) return html;
  const existing = html.match(autoAdTag) ?? [];
  if (existing.length === 1 && existing[0] === tag) return html;
  // Keep a single canonical tag even when an older page had one hard-coded.
  return html.replace(autoAdTag, '').replace(/<\/head\s*>/i, (close) => `  ${tag}\n${close}`);
}

export function addAutoAdsToOutput(outDir) {
  const tags = readFileSync(join(outDir, 'index.html'), 'utf8').match(autoAdTag);
  if (tags?.length !== 1) throw new Error('Expected one canonical AdSense tag in site/index.html');

  function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      if (!entry.isFile() || !/\.html$/i.test(entry.name)) continue;
      const html = readFileSync(path, 'utf8');
      const updated = applyAutoAds(html, path, tags[0]);
      if (updated !== html) writeFileSync(path, updated, 'utf8');
    }
  }
  walk(outDir);
}
