/**
 * sw.js — Face Recognition System (root demo) Service Worker
 *
 * Strategy (mirrors examples/TMS/sw.js — "always-latest code + offline-capable"):
 *  - App shell (*.html / js/core/*.js / js/icons.js / manifest) → network-first:
 *    online always serves the freshest server copy; offline falls back to cache.
 *  - Heavy assets (models/, js/lib/ — near-immutable) → cache-first. The files the
 *    face pages need on this device are fetched on install (5-9 MB), so they work
 *    offline even if never opened; the rest (SFace, other libraries) on first use.
 *
 * Scope note: this SW is registered from "./sw.js" at the repo root, giving it
 * scope "/". The TMS example registers its own SW from examples/TMS/sw.js with the
 * narrower scope "/examples/TMS/", which wins for pages under it — so the two
 * coexist. Root demo pages load js/icons.js (which registers THIS sw); TMS pages
 * do not load icons.js, so they are unaffected.
 *
 * Update flow: bump VERSION → new SW installs → activate clears old caches →
 * clients.claim() takes control. Pages are reloaded by the browser on next nav.
 * An app update keeps the heavy files; bump STATIC_VERSION only when one of them changes.
 */

const VERSION = 'faceapi-v16';
const APP_CACHE = `app-${VERSION}`;
const STATIC_VERSION = 'faceapi-v12';
const STATIC_CACHE = `static-${STATIC_VERSION}`;
// Caches are shared by the whole origin: clean up only our own, never the other app's.
const OWN_CACHE = /^(app|static)-faceapi-v/;

// App shell — network-first; precached so the first offline load has a shell.
const APP_SHELL = [
    './',
    './home.html',
    './index.html',
    './face_register.html',
    './face_verify.html',
    './face_verify_image.html',
    './face_verify_adhoc.html',
    './face_compare.html',
    './settings.html',
    './offline.html',
    './css/shell.css',
    './js/ui/i18n.js',
    './js/ui/shell.js',
    './manifest.webmanifest',
    './favicon.svg',
    './icons/icon-192.png',
    './icons/icon-512.png',
    './icons/icon-192-maskable.png',
    './icons/icon-512-maskable.png',
    './js/icons.js',
    './js/core/DeviceProfile.js',
    './js/core/PerfOverlay.js',
    './js/core/utils.js',
    './js/core/FaceStorage.js',
    './js/core/FaceMatcher.js',
    './js/core/FaceCompare.js',
    './js/core/SFace.js',
    './js/core/Download.js',
    './js/core/Quality.js',
    './js/core/FaceRegistrationManager.js'
];

// index.html always uses the tiny detector; the other pages pick theirs with this same function.
importScripts('./js/core/DeviceProfile.js');
const DETECTORS = ['tiny_face_detector_model'];
if (self.DeviceProfile.recommendDetectorModel() === 'ssd') DETECTORS.push('ssd_mobilenetv1_model');
const OFFLINE_ASSETS = [
    './js/lib/face-api.js',
    ...[...DETECTORS, 'face_landmark_68_model', 'face_recognition_model']
        .flatMap((name) => [`./models/${name}-weights_manifest.json`, `./models/${name}.bin`])
];

// Best effort: a failed download never blocks the app; cache-first fetches it on use.
async function precacheOfflineAssets() {
    const cache = await caches.open(STATIC_CACHE);
    await Promise.all(OFFLINE_ASSETS.map(async (url) => {
        if (!(await cache.match(url))) await cache.add(url).catch(() => {});
    }));
}

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(APP_CACHE).then((c) => c.addAll(APP_SHELL)).catch(() => {})
            .then(precacheOfflineAssets).catch(() => {})
    );
    // The new SW waits as soon as it finishes installing — these are stateless
    // demo pages (no in-progress flow to protect, unlike TMS clock-in).
});

// A new version waits until the person presses "Update now".
self.addEventListener('message', (event) => {
    if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(
            keys.filter((k) => OWN_CACHE.test(k) && k !== APP_CACHE && k !== STATIC_CACHE)
                .map((k) => caches.delete(k))
        );
        await self.clients.claim();
    })());
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;

    const url = new URL(req.url);
    // Only handle same-origin requests; let cross-origin (CDNs, APIs) pass through.
    if (url.origin !== self.location.origin) return;
    // Do not intercept the TMS sub-app — it has its own service worker.
    if (url.pathname.includes('/examples/TMS/')) return;

    const isHeavy =
        url.pathname.includes('/models/') ||
        url.pathname.includes('/js/lib/');

    event.respondWith(isHeavy ? cacheFirst(req) : networkFirst(req));
});

async function cacheFirst(req) {
    const cache = await caches.open(STATIC_CACHE);
    const hit = await cache.match(req);
    if (hit) return hit;
    try {
        const res = await fetch(req);
        if (res && res.ok) cache.put(req, res.clone());
        return res;
    } catch (e) {
        return hit || Response.error();
    }
}

async function networkFirst(req) {
    const cache = await caches.open(APP_CACHE);
    try {
        const res = await fetch(req, { cache: 'no-store' });
        if (res && res.ok) cache.put(req, res.clone());
        return res;
    } catch (e) {
        const hit = await cache.match(req);
        if (hit) return hit;
        // Offline navigation with no cached match → fall back to the home shell.
        if (req.mode === 'navigate') {
            const shell = await cache.match('./offline.html');
            if (shell) return shell;
        }
        return Response.error();
    }
}
