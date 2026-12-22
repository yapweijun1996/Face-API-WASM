const test = require('node:test');
const assert = require('node:assert');
const { measure, warning, steady, gate } = require('./Quality.js');

/** A 112x112 picture whose grey value comes from f(x, y). */
function picture(f) {
    const data = new Uint8ClampedArray(112 * 112 * 4);
    for (let y = 0; y < 112; y++) {
        for (let x = 0; x < 112; x++) data.fill(f(x, y), (y * 112 + x) * 4, (y * 112 + x) * 4 + 3);
    }
    return { data, width: 112 };
}
const stripes = (low, high) => picture((x) => (x % 8 < 4 ? low : high));

test('warning: hard edges in good light are fine', () => {
    assert.strictEqual(warning(measure(stripes(60, 220))), '');
});

test('warning: a smooth gradient is blurry', () => {
    assert.strictEqual(warning(measure(picture((x) => 80 + x))), 'Blurry photo');
});

test('warning: dim but sharp is dark, not blurry', () => {
    assert.strictEqual(warning(measure(stripes(10, 70))), 'Too dark');
});

test('warning: dark and featureless is both', () => {
    assert.strictEqual(warning(measure(picture(() => 20))), 'Blurry and too dark');
});

test('steady: shows a value only after it repeats', () => {
    const settle = steady();
    assert.deepStrictEqual(['Too dark', '', 'Too dark', 'Too dark', '', ''].map(settle), ['', '', '', 'Too dark', 'Too dark', '']);
});

test('gate: skips bad frames, but not for ever', () => {
    const skip = gate(15000);
    assert.strictEqual(skip('Too dark', 1000), true);
    assert.strictEqual(skip('Blurry photo', 15999), true);
    assert.strictEqual(skip('Too dark', 16000), false);
    assert.strictEqual(skip('Too dark', 20000), false);
    assert.strictEqual(skip('', 21000), false);
    assert.strictEqual(skip('Too dark', 22000), true);
});
