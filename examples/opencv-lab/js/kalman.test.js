'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { createFaceSmoother, AHEAD } = require('./kalman.js');

/** A 100 px wide face centred on (x, y). */
const face = (x, y = 200, size = 100) => ({
    box: { x: x - size / 2, y: y - size / 2, width: size, height: size },
    points: [[x - 20, y - 10], [x + 20, y - 10], [x, y], [x - 15, y + 20], [x + 15, y + 20]]
});
const centre = ({ box }) => box.x + box.width / 2;

/** Feed one detection every 0.3 s; returns the time of the last one. */
function feed(smoother, positions) {
    positions.forEach((x, i) => smoother.update(face(x), i * 0.3));
    return (positions.length - 1) * 0.3;
}

test('nothing before the first detection, then the detection itself', () => {
    const smoother = createFaceSmoother();
    assert.strictEqual(smoother.predict(0), null);
    smoother.update(face(300), 0);
    assert.deepStrictEqual(smoother.predict(0.2), face(300));
});

test('a still face with wobbling detections stays put', () => {
    const smoother = createFaceSmoother();
    const wobble = [0, 1, -1, 1, 0, -1, 1, -1, 0, 1, -1, 0];
    const shown = wobble.map((w, i) => {
        smoother.update(face(300 + w), i * 0.3);
        return centre(smoother.predict(i * 0.3 + 0.25));
    });
    assert.ok(shown.slice(4).every((x) => Math.abs(x - 300) < 1), shown.join());
});

test('a moving face is predicted ahead, points moving with the box', () => {
    const smoother = createFaceSmoother();
    const last = feed(smoother, [100, 130, 160, 190, 220, 250, 280]); // 100 px per second
    const ahead = smoother.predict(last + 0.3);
    assert.ok(Math.abs(centre(ahead) - 310) < 5, `${centre(ahead)}`);
    assert.ok(Math.abs(ahead.points[2][0] - centre(ahead)) < 0.5);
});

test('prediction stops after AHEAD seconds', () => {
    const smoother = createFaceSmoother();
    const last = feed(smoother, [100, 130, 160, 190]);
    assert.deepStrictEqual(smoother.predict(last + AHEAD), smoother.predict(last + 10));
});

for (const [name, next, time] of [
    ['a jump to another face', face(600), 1.2],
    ['a much bigger face', face(190, 200, 180), 1.2],
    ['a long gap', face(220), 5]
]) {
    test(`${name} starts again instead of gliding`, () => {
        const smoother = createFaceSmoother();
        feed(smoother, [100, 130, 160, 190]);
        smoother.update(next, time);
        assert.deepStrictEqual(smoother.predict(time + 0.3), next);
    });
}

test('reset forgets the face, and the input is never changed', () => {
    const smoother = createFaceSmoother();
    const input = face(100);
    smoother.update(input, 0);
    smoother.update(face(130), 0.3);
    assert.deepStrictEqual(input, face(100));
    smoother.reset();
    assert.strictEqual(smoother.predict(0.4), null);
});
