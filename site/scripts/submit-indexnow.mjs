import https from 'node:https';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const host = 'books.aimake.cc';
const key = '8d470adea45f876b543ff67d291aa27f';
const keyLocation = `https://${host}/${key}.txt`;

const sitemapPath = join(dirname(fileURLToPath(import.meta.url)), '..', '.vitepress', 'dist', 'sitemap.xml');
const sitemap = readFileSync(sitemapPath, 'utf8');
const urlList = [...new Set([
  ...[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim()),
  `https://${host}/llms.txt`,
])];

if (!urlList.length) {
  throw new Error(`No URLs found in ${sitemapPath}; run npm run build:public first.`);
}

console.log(`Submitting ${urlList.length} URLs from sitemap.xml + /llms.txt to IndexNow...`);

const payload = JSON.stringify({
  host,
  key,
  keyLocation,
  urlList,
});

const req = https.request(
  'https://api.indexnow.org/indexnow',
  {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(payload),
    },
  },
  (res) => {
    console.log(`IndexNow submission response code: ${res.statusCode} (${res.statusMessage})`);
    if (res.statusCode === 200 || res.statusCode === 202) {
      console.log('✅ IndexNow successfully received the URL batch for instant indexing by Bing/Yandex.');
    } else {
      console.log(`ℹ️ Status details: ${res.statusCode}`);
    }
  }
);

req.on('error', (err) => {
  console.error('IndexNow submission failed:', err.message);
});

req.write(payload);
req.end();
