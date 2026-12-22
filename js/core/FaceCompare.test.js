const test = require('node:test');
const assert = require('node:assert');

require('./utils.js');
const { scoreAgainst, toScore, verdict, findOutliers } = require('./FaceCompare.js');

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

test('scoreAgainst: no references returns null', () => {
    assert.strictEqual(scoreAgainst([0], []), null);
});

test('scoreAgainst: single reference uses its distance', () => {
    const r = scoreAgainst([0], [[0.3]]);
    near(r.score, 0.3);
    assert.strictEqual(r.bestIndex, 0);
});

test('scoreAgainst: averages the 3 nearest, not the single best', () => {
    const r = scoreAgainst([0], [[0.9], [0.1], [0.8], [0.7], [2]]);
    near(r.score, (0.1 + 0.7 + 0.8) / 3);
    near(r.best, 0.1);
    assert.strictEqual(r.bestIndex, 1);
});

test('toScore: anchors, ends and order', () => {
    assert.deepStrictEqual([0, 0.38, 0.48, 0.9, 2].map((d) => toScore(d)), [100, 85, 70, 0, 0]);
    assert.ok(toScore(0.2) > toScore(0.3));
});

test('verdict: same, unsure and different bands', () => {
    assert.strictEqual(verdict(85, 85), 'same');
    assert.strictEqual(verdict(84, 85), 'unsure');
    assert.strictEqual(verdict(70, 85), 'unsure');
    assert.strictEqual(verdict(69, 85), 'different');
});

test('findOutliers: flags the reference far from all others', () => {
    assert.deepStrictEqual(findOutliers([[0], [0.1], [0.2], [3]]), [3]);
});

test('findOutliers: needs at least 3 references', () => {
    assert.deepStrictEqual(findOutliers([[0], [3]]), []);
});

test('verdict: a reported look-alike (distance 0.42) is not "same" at 85', () => {
    assert.strictEqual(verdict(toScore(0.42), 85), 'unsure');
    assert.strictEqual(verdict(toScore(0.34), 85), 'same');
});

test('toScore: each model has its own scale', () => {
    assert.strictEqual(toScore(1.03, 'sface'), 85);
    assert.strictEqual(toScore(1.128, 'sface'), 70);
    assert.strictEqual(toScore(1.03, 'faceapi'), 0);
});
