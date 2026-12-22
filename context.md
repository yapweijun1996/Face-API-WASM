# Context

Read this first. It holds what you cannot quickly learn from the code; follow the pointers for the rest.
Last checked: 2026-12-22 (app 1.4.0).

## What this is

A static, client-side face recognition demo: plain HTML + JS, no build step, no server API.
Photos and face data stay in the browser. `main` deploys straight to GitHub Pages:
https://yapweijun1996.github.io/Face-API-WASM/ — **a push to `main` is a release.**

## Map

| Where | What |
|---|---|
| `face_compare.html` | Photo Compare: Person A (1-100 photos) vs unknown photos. Newest page; only one with SFace |
| `face_register.html`, `face_verify*.html` | Registration and live / image / ad-hoc verification |
| `js/core/` | Logic with unit tests (`*.test.js` beside it) |
| `js/ui/` | `shell.js` (header, theme, PWA update), `i18n.js` (6 languages) |
| `js/lib/`, `models/` | Vendored libraries and weights; cached first by `sw.js` |
| `examples/TMS/` | Separate attendance PWA with its own service worker and README |
| `0_backup/` | Old copies. Do not edit or cite |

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
- **The 85% line is weakly supported:** set and tested on 40 synthetic photos of 4 invented people. Re-test on consented real photos before relying on it.
- `faceapi.env.monkeyPatch()` also replaces canvas creation. To change `fetch` only, set `faceapi.env.getEnv().fetch`.
- `js/core/Download.js` hard-codes model file sizes for progress; its test fails when a model changes.
- Pages cannot send COOP/COEP headers, so ONNX Runtime runs single-threaded.

## Models and licences

face-api weights: recognition net is from dlib (author released it to the public domain).
SFace: Apache 2.0 (`models/sface/LICENSE`). Training-data provenance is a separate, open risk for commercial use.
InsightFace pretrained weights are non-commercial: do not add them.

## More

- Setup, parameters, architecture: `README.md`
- Older roadmap (written 2026-06-13; check against code before acting): `docs/improvement-plan.md`
- TMS UI checklist: `docs/tms-ui-ux-checklist.md`
