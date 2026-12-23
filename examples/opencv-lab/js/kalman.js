/*
 * Constant-velocity Kalman filter for the live face box and 5 points. Display only: recognition
 * always uses the raw detection. Times are in seconds, at the moment the camera frame was taken.
 */
(function (root) {
    'use strict';

    const NOISE = 0.02; // how much a detection wobbles, as a share of the face width
    const ACCEL = 0.5; // how quickly a head changes speed, in face widths per second squared
    const SHAPE = 0.3; // the same for size and point positions, which barely change
    const STILL = 0.1; // speeds well under this, in face widths per second, are treated as wobble
    const JUMP = 0.6; // a move this far from the prediction, in face widths, is another face
    const GAP = 1.5; // seconds without a detection before starting again
    const AHEAD = 0.5; // never predict further than this past the last detection

    /** One number with its speed, and the 2x2 covariance of the two. */
    const track = (value, r, width) => ({ p: value, v: 0, pp: r, pv: 0, vv: width * width });

    function correct(s, z, dt, q, r) {
        s.p += s.v * dt;
        s.pp += 2 * dt * s.pv + dt * dt * s.vv + q * dt ** 4 / 4;
        s.pv += dt * s.vv + q * dt ** 3 / 2;
        s.vv += q * dt * dt;
        const kp = s.pp / (s.pp + r);
        const kv = s.pv / (s.pp + r);
        const miss = z - s.p;
        s.p += kp * miss;
        s.v += kv * miss;
        s.vv -= kv * s.pv;
        s.pv *= 1 - kp;
        s.pp *= 1 - kp;
    }

    // Centre x and y, which may move; then width, height and each point from the centre, which only wobble.
    function flatten({ box, points }) {
        const x = box.x + box.width / 2;
        const y = box.y + box.height / 2;
        return [x, y, box.width, box.height, ...points.flatMap(([px, py]) => [px - x, py - y])];
    }

    function createFaceSmoother({ noise = NOISE, accel = ACCEL, shape = SHAPE, still = STILL } = {}) {
        let tracks = null;
        let time = 0;

        /** The face expected at time `t`, or null before the first detection. */
        function predict(t) {
            if (!tracks) return null;
            const ahead = Math.min(AHEAD, Math.max(0, t - time));
            const [cx, cy, width, height, ...rest] = tracks.map((s) => s.p);
            // Only the movement of the whole face is predicted, faded out when it is nearly still.
            const speed = tracks[0].v ** 2 + tracks[1].v ** 2;
            const trust = speed / (speed + (still * width) ** 2) || 0;
            const x = cx + tracks[0].v * ahead * trust;
            const y = cy + tracks[1].v * ahead * trust;
            return {
                box: { x: x - width / 2, y: y - height / 2, width, height },
                points: [0, 1, 2, 3, 4].map((i) => [x + rest[i * 2], y + rest[i * 2 + 1]])
            };
        }

        /** Add the detection from the frame taken at time `t`. */
        function update(face, t) {
            const values = flatten(face);
            const width = face.box.width;
            const r = (noise * width) ** 2;
            const dt = t - time;
            const expected = predict(t);
            const moved = expected && Math.hypot(values[0] - expected.box.x - expected.box.width / 2,
                values[1] - expected.box.y - expected.box.height / 2);
            const resized = expected && Math.max(width / expected.box.width, expected.box.width / width);
            time = t;
            if (!expected || dt <= 0 || dt > GAP || moved > JUMP * width || resized > 1.5) {
                tracks = values.map((value) => track(value, r, width));
                return;
            }
            tracks.forEach((s, i) => correct(s, values[i], dt, ((i < 2 ? accel : shape) * width) ** 2, r));
        }

        return { update, predict, reset: () => { tracks = null; } };
    }

    const api = { createFaceSmoother, AHEAD };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.Kalman = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
