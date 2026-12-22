// 圏外用のキャッシュ。
// 配信するファイルを変えたら VERSION を上げ、増やしたら FILES に足す（どちらもテストで確かめる）。
const VERSION = '1';
const PREFIX = 'jumoku-karte-app-';
const CACHE = PREFIX + VERSION;
const FILES = [
  './index.html',
  './manifest.json',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './src/ui/app.css',
  './src/ui/app.js',
  './src/ui/offline.js',
];

const INDEX = new URL('./index.html', self.location).href;
const URLS = new Set(FILES.map((f) => new URL(f, self.location).href));

// skipWaiting は使わない。使用中に新旧のファイルが混ざるのを防ぐため、
// 新しい版はアプリを閉じて開き直したときに切り替わる。
self.addEventListener('install', (e) => {
  // reload：ブラウザのHTTPキャッシュに残った古いファイルを保存しない
  const requests = FILES.map((f) => new Request(f, { cache: 'reload' }));
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(requests)));
});

// 同じドメインの他のアプリや試作版のキャッシュは消さない
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)),
  )));
});

self.addEventListener('message', (e) => {
  if (e.data === 'version') e.ports[0].postMessage(VERSION);
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  url.search = '';
  url.hash = '';
  const key = url.href === new URL('./', self.location).href ? INDEX : url.href;
  if (!URLS.has(key)) return; // 自分のファイル以外（reference/ の試作版など）には関わらない
  // caches.match() はドメイン全体を探すので使わず、自分のキャッシュだけを見る
  e.respondWith(caches.open(CACHE).then((c) => c.match(key)).then((r) => r || fetch(e.request)));
});
