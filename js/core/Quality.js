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

    const api = { measure, warning };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.Quality = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
