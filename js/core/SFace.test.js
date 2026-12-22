const test = require('node:test');
const assert = require('node:assert');
const { similarity, fivePoints, TEMPLATE } = require('./SFace.js');

const apply = ([a, b, c, d, e, f], [x, y]) => [a * x + c * y + e, b * x + d * y + f];

test('similarity: undoes a rotation, scale and shift', () => {
    const angle = 0.4;
    const moved = TEMPLATE.map(([x, y]) => [
        3 * (x * Math.cos(angle) - y * Math.sin(angle)) + 50,
        3 * (x * Math.sin(angle) + y * Math.cos(angle)) - 20
    ]);
    const m = similarity(moved, TEMPLATE);
    moved.forEach((p, i) => apply(m, p).forEach((v, j) => assert.ok(Math.abs(v - TEMPLATE[i][j]) < 1e-6)));
});

test('fivePoints: eye centres, nose tip and mouth corners', () => {
    const landmarks = Array.from({ length: 68 }, (_, i) => ({ x: i, y: i * 2 }));
    assert.deepStrictEqual(fivePoints(landmarks), [[38.5, 77], [44.5, 89], [30, 60], [48, 96], [54, 108]]);
});
