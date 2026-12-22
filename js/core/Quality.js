/**
 * Quality.js
 * ----------
 * Says whether a face is too blurry or too dark to compare reliably.
 * Measured on the aligned 112x112 face crop, so photo size and background do not matter.
 */
(function (root) {
    'use strict';

    /** Middle of the crop: the warp can leave black corners and background further out. */
    const FROM = 16;
    const TO = 96;

    /*
     * Set on 64 synthetic photos, loaded the way the page loads them: untouched ones measured at
     * least 153 sharpness (90-degree profiles are the softest) and 85 brightness. The limit is kept
     * below that, so only clear blur is reported; mild blur passes.
     */
    const MIN_SHARPNESS = 140;
    const MIN_BRIGHTNESS = 60;
    const TYPICAL_BRIGHTNESS = 145;

    /** brightness: mean grey 0-255. sharpness: variance of the Laplacian (edges), corrected for brightness. */
    function measure({ data, width }) {
        const grey = (x, y) => {
            const i = (y * width + x) * 4;
            return 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        };
        let light = 0;
        let sum = 0;
        let squares = 0;
        const count = (TO - FROM) ** 2;
        for (let y = FROM; y < TO; y++) {
            for (let x = FROM; x < TO; x++) {
                const here = grey(x, y);
                const edge = grey(x - 1, y) + grey(x + 1, y) + grey(x, y - 1) + grey(x, y + 1) - 4 * here;
                light += here;
                sum += edge;
                squares += edge * edge;
            }
        }
        const brightness = light / count;
        // Dimming a photo shrinks its edges too; without this a dim sharp photo counts as blurry.
        const gain = (TYPICAL_BRIGHTNESS / Math.max(brightness, 1)) ** 2;
        return { brightness, sharpness: (squares / count - (sum / count) ** 2) * gain };
    }

    /** What is wrong with a face, ready to show, or '' when it looks usable. */
    function warning({ brightness, sharpness }) {
        const dark = brightness < MIN_BRIGHTNESS;
        const blurry = sharpness < MIN_SHARPNESS;
        if (dark && blurry) return 'Blurry and too dark';
        if (dark) return 'Too dark';
        return blurry ? 'Blurry photo' : '';
    }

    /**
     * warning() for one face in an image, video or canvas. `positions` are its 68 landmarks in the
     * source's pixels. The source is first reduced to 1024px, the size the limits were set at.
     */
    function check(source, positions) {
        const width = source.naturalWidth || source.videoWidth || source.width;
        const height = source.naturalHeight || source.videoHeight || source.height;
        const scale = Math.min(1, 1024 / Math.max(width, height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(height * scale);
        canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
        const crop = root.SFace.alignedCrop(canvas, positions.map((p) => ({ x: p.x * scale, y: p.y * scale })));
        return warning(measure(crop.getContext('2d').getImageData(0, 0, crop.width, crop.height)));
    }

    /** Pass a value on only once it has come twice in a row, so a live warning does not flicker. */
    function steady() {
        let previous = '';
        let shown = '';
        return (value) => {
            if (value === previous) shown = value;
            previous = value;
            return shown;
        };
    }

    /**
     * Whether to skip a frame that has a problem. A camera that is always soft or dim must still be
     * usable, so after `limit` ms of nothing but bad frames they are let through until a good one.
     */
    function gate(limit = 15000) {
        let since = null;
        return (problem, now) => {
            if (!problem) since = null;
            else if (since === null) since = now;
            return Boolean(problem) && now - since < limit;
        };
    }

    /** Put the warning over a video (or remove it with ''). */
    function show(video, text) {
        const box = video.parentElement;
        let note = box.querySelector('.quality-note');
        if (!note) {
            if (!text) return;
            note = document.createElement('div');
            note.className = 'quality-note';
            note.setAttribute('role', 'status');
            box.appendChild(note);
        }
        // Compare with what was last set: the shown text may be a translation.
        if (note.dataset.key === text) return;
        note.dataset.key = text;
        note.textContent = text;
        note.hidden = !text;
    }

    /** For a camera loop: call with each detection (or null); looks twice a second. */
    function watch(video) {
        let settle = steady();
        let last = 0;
        const reset = () => {
            settle = steady();
            show(video, '');
        };
        video.addEventListener('emptied', reset); // the camera was stopped
        return (detection) => {
            if (!detection || !video.srcObject) return reset();
            if (performance.now() - last < 500) return;
            last = performance.now();
            show(video, settle(check(video, detection.landmarks.positions)));
        };
    }

    const api = { measure, warning, check, steady, gate, watch };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.Quality = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
