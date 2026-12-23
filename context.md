# Context

Read this first. It holds what you cannot quickly learn from the code; follow the pointers for the rest.
Last checked: 2026-12-23 (app 1.13.0).

## What this is

A static, client-side face recognition demo: plain HTML + JS, no build step, no server API.
Photos and face data stay in the browser. A push to `main` runs the tests and, if they pass, deploys to GitHub Pages:
https://yapweijun1996.github.io/Face-API-WASM/ — **a push to `main` is a release.**

## Map

| Where | What |
|---|---|
| `face_compare.html` | Photo Compare: Person A (1-100 photos) vs unknown photos. Newest page; only one with SFace (its default since 2026-12-22; a saved choice wins) |
| `face_register.html`, `face_verify*.html` | Registration and live / image / ad-hoc verification |
| `js/core/` | Logic with unit tests (`*.test.js` beside it) |
| `js/ui/` | `shell.js` (header, theme, PWA update), `i18n.js` (6 languages) |
| `js/lib/`, `models/` | Vendored libraries and weights; cached first by `sw.js` |
| `examples/TMS/` | Separate attendance PWA with its own service worker (bump its `VERSION` too) and README; clock-in rules and limits are in `js/tms-rules.js`, backup and photo retention in `js/tms-backup.js` |
| `0_backup/` | Old copies, not published. Do not edit or cite |
| `scripts/build-site.mjs` | Allow-list of files published to the site; add new top-level folders there |

## Commands

```bash
python3 serve.py                      # http://localhost:8080/home.html
npm run lint && npm run test:all      # what CI runs
```

Unit tests do not load the pages. After changing a page, run it in a real browser with real photos,
including reading one face with each model.

## Rules for changes

- UI text is written in English; add its translations (zh, ms, vi, ja, ko) to `js/ui/i18n.js`.
- Releasing page or script changes: bump `VERSION` in both `js/ui/shell.js` and `sw.js`, and add new files to `APP_SHELL` in `sw.js`.
- Changing a file in `js/lib/` or `models/`: also bump `STATIC_VERSION` in `sw.js`; those files are cached first and survive app updates.
- Viewport stays locked (`maximum-scale=1, user-scalable=no`): owner's decision for the PWA.
- Before merging UI: look at screenshots at 1440, 768 and 390 px; tap targets at least 44px.
- Do not add test photos or anyone's face data to the repo.

## Banned approaches (owner decisions, 2026-06-14)

Do not add: MiniFASNet client-side liveness (tested, did not work), random-action challenge liveness
(blink, smile, head turn), or PIN / admin approval as an anti-spoofing fallback.
Liveness is the VLM path in `examples/TMS/` only.

## Facts that surprise people

- **Backend is WebGL, not WASM**, despite the repo name: the bundled `face-api.js` has no `faceapi.tf.wasm`, so pages fall back.
- **Scores are not probabilities.** Photo Compare rescales distance to 0-100 per model (`js/core/FaceCompare.js`, `MODELS`).
- **The 85% line is weakly supported:** see Model test below.
- `faceapi.env.monkeyPatch()` also replaces canvas creation. To change `fetch` only, set `faceapi.env.getEnv().fetch`.
- `js/core/Download.js` hard-codes model file sizes for progress; its test fails when a model changes.
- Pages cannot send COOP/COEP headers, so ONNX Runtime runs single-threaded.

- TMS: a shift counts on its clock-in day. Deleting a person deletes their photos but keeps their records for payroll.
- TMS: a new attendance field must be added to the lists in `tms-backup.js`, or a restore drops it.
- TMS: the largest `recordId` of a person is their latest record; the clock relies on it.
- TMS: the hours of a day come from the roster (`employee.roster[day]`, only days that differ), else the person's own
  (`employee.schedule`), else the company's. Always ask `TmsRules.shiftOn`; the day is the one the shift starts on.
- TMS: absences are derived on read (`TmsRules.absences`, last 62 days) and never stored; `settings.workDays` decides
  only them, not late/early. The records table mixes in these rows (`absent: true`, no `recordId`).
- Known limits, TMS: one shift per person per day; no company-wide holidays (each absence is turned into leave by hand); late/early status is fixed when
  clocking, so earlier records keep theirs; photos of staff deleted before 1.10.0 are still stored; backup files are not encrypted and were not tried on a phone.

## Model test (2026-12-22)

4 invented people, AI-generated photos, 3 originals enrolled each, 85% line, app 1.4.0, in Chrome.

| Photos tested | face-api: same / strangers accepted | SFace: same / strangers accepted |
|---|---|---|
| 28 other angles, incl. profiles | 23/28, 0/84 | 27/28, 0/84 |
| 24 new scenes (selfie, street, night, glasses, laugh, older) | 23/24, 0/72 | 24/24, 0/72 |

- Misses are mostly 90-degree profiles.
- Optimistic: the 24 new ones are near-frontal edits of an enrolled photo, and the 85% line was set on the 40 originals.
- Highest stranger score with SFace was 84, one point under the line. Do not lower it on this evidence.
- No real photos tested. Re-test with consented ones before relying on any number here.
- Verification pages (`FaceMatcher.DEFAULT_THRESHOLD`, separate from the 85% line above), all pairs of the 40 originals,
  tiny / SSD detector, 2026-12-23: 0.6 accepts 56% / 65% of stranger pairs, 0.45 accepts 12% / 14% and
  94% / 91% of same-person pairs, 0.4 accepts 3% / 3% and 84% / 81%. The owner chose 0.45 over the usual 0.6.
  Settings saved earlier keep their stored value. Image Verification retries variants, so its rates are higher.
- Photos live outside the repo, on the owner's Mac VM: `~/face-testset-extra/`.

Blur and darkness warnings (`js/core/Quality.js`) were set on the same photos: no untouched photo was flagged,
mild blur passes, and no real camera photo was tried.
The same limits drive the hint on the registration and verification pages, including live video, where they
are the least tested: webcam frames are softer than the photos they were set on.
Registration skips frames that get a warning; after 15 s with no good frame it captures them anyway
(`Quality.gate`), so a soft webcam slows registration but cannot block it.

## Models and licences

face-api weights: recognition net is from dlib (author released it to the public domain).
SFace: Apache 2.0 (`models/sface/LICENSE`). Training-data provenance is a separate, open risk for commercial use.
InsightFace pretrained weights are non-commercial: do not add them.

## More

- Setup, parameters, architecture: `README.md`
- Older roadmap (written 2026-06-13; check against code before acting): `docs/improvement-plan.md`
- TMS UI checklist: `docs/tms-ui-ux-checklist.md`

## OpenCV.js lab (`examples/opencv-lab/`)

Stand-alone test pages, one per feature, listed in its `index.html`. Test 26 (`facematch.html`) recognises
faces with OpenCV.js alone: YuNet detects, `dnn` runs the int8 SFace model, `js/core/SFace.js` supplies the
alignment maths. The pipeline is `js/face-core.js`, run in `js/face-worker.js`, or on the page if the
worker fails. The live box can be smoothed and predicted by `js/kalman.js` (Smooth, off by default; display only; tried on
fake video, not a real webcam). Keep images at 1024 px or less, or YuNet runs out of memory in this build.
On the 64 synthetic photos with one front reference per person: same person 51/52 "same", 1 "not sure";
strangers 0/156 "same", 28 "not sure".

Progress (2026-12-22): test 26 can also compare the reference photo live with the webcam and shows each
step (5 points, 112 px crop, 128 numbers, distance), with a mirror toggle and camera choice. Checked in desktop Chrome with a fake camera only.
Still unverified:
- Real phones, touch, Safari and Firefox.
- Switching between real cameras (front/back); only fake devices were used.
- Real camera photos and a real webcam; all accuracy figures are from synthetic faces.
- Blur and darkness thresholds on real webcams (other face pages; test 26 has no such warning).
- PWA update and offline.
- No anti-spoofing: a photo of a photo passes.

### What this OpenCV.js build has (4.14.0, checked 2026-12-23 in Node)

- Present: `QRCodeDetector`, `barcode_BarcodeDetector`, `FaceDetectorYN`, `aruco_ArucoDetector`, `readNetFromONNX`,
  `ORB`, `AKAZE`, `matchTemplate`, `grabCut`, `solvePnP`, `HOGDescriptor`, `CascadeClassifier`.
- Absent: `BarcodeDetector` (only the `barcode_` name), `FaceRecognizerSF`, `SIFT`, `KalmanFilter`, `Stitcher`.
  Look for a prefixed name before calling something missing.
- `barcode_BarcodeDetector` reads EAN/UPC only and depends on the code's size in the picture; see below.

### Lessons

- Images above about 1024 px can run YuNet out of memory.
- `js/core/SFace.js` does not export the crop size; test 26 uses 112.
- Counting (test 6) separates objects from a background by contrast, with no trained model. A plain matte
  background works; reflective metal, bins in frame or overlapping cartons give wrong counts.
- A counting rule tuned on one image broke others twice (grey parts cut as shadow: 7 pencils counted as 14;
  a panel rule broke a row of cartons). Re-run every earlier test image after a rule change.

## Experiments outside this repo (2026-12-23)

Local prototypes on the owner's Mac, not deployed. Figures are as reported by the agents that built them,
on very few images; treat them as leads, not results.

- Reading text with OpenCV `dnn` + PP-OCRv6 tiny (needs fixed-shape model copies): 31/31 key fields on a
  sample purchase order; 16/16 bin labels found, 15 exact, on one shelf photo.
- Stock-take page: QR location scan, label reading, known item names to correct misreads, ZXing item scan
  checked against the item list (`code,name`), CSV/JSON export. Not tried on a phone. Open question: does a
  location label name the shelf above or below it?
- Cardboard boxes with D-FINE-S (runs on Transformers.js, not OpenCV): separates overlapping boxes that
  contour counting cannot. Its Objects365 training data is academic-only: settle that before commercial use.

### Barcode and gauge spikes (2026-12-23, desktop Chrome, mostly generated images; agent-reported)

- Barcodes: `zxing-wasm` (MIT, over `zxing-cpp`, Apache-2.0, about 427 KB gzipped) read clear Code 128, EAN-13
  and QR 45/45, median 15 ms, but gave 9 wrong results on 3000 damaged codes. Check every read against an
  expected list. It needs extra rotated passes for tilted 1D codes.
- OpenCV's detector on clear EAN-13: 0/15 in one call, 13/15 retried at six sizes, with more wrong reads.
- The native `BarcodeDetector` is missing in Firefox and, by default, in Safari (MDN, not device-tested).
- Analogue gauges with OpenCV.js: 193/200 generated straight-on dials read (max error 0.5%), 0 of 8 real
  photos read, and wrong values when the camera was rolled 8 degrees. Not usable on real gauges as built.
- Test 27 (`barcode.html`, 2026-12-23) reads barcodes with the vendored ZXing in `js/lib/zxing/`. `sw.js` serves `js/lib/` cache-first: rename the folder or bump `STATIC_VERSION` when upgrading. Untested on a real phone or iOS Safari.
  `home.html` links to it (English only).
