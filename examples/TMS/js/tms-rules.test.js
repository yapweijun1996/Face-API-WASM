const test = require('node:test');
const assert = require('node:assert');
const R = require('./tms-rules.js');

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const COOL = MIN;
const at = (day, h, m = 0) => new Date(2026, 0, day, h, m).getTime();
const both = (last, now) => [R.decideClock(last, now, false, COOL), R.decideClock(last, now, true, COOL)];

test('first ever clock is in', () => {
    assert.deepStrictEqual(both(null, at(1, 9)), ['in', 'in']);
});

test('after in: no automatic out for 30 minutes, manual may', () => {
    const last = { type: 'in', timestamp: at(1, 9) };
    assert.deepStrictEqual(both(last, at(1, 9, 29)), ['wait', 'out']);
    assert.deepStrictEqual(both(last, at(1, 9, 31)), ['out', 'out']);
});

test('early clock-out is offered only a few seconds after the in', () => {
    const last = { type: 'in', timestamp: at(1, 9) };
    assert.strictEqual(R.canClockOutEarly(last, at(1, 9) + 4000, COOL), false);
    assert.strictEqual(R.canClockOutEarly(last, at(1, 9) + 6000, COOL), true);
    assert.strictEqual(R.canClockOutEarly(last, at(2, 9), COOL), false);
    assert.strictEqual(R.canClockOutEarly({ type: 'out', timestamp: at(1, 9) }, at(1, 10), COOL), false);
    assert.strictEqual(R.canClockOutEarly(null, at(1, 9), COOL), false);
});

test('an in is closed within 16h, unclosed after', () => {
    const last = { type: 'in', timestamp: at(1, 6) };
    assert.deepStrictEqual(both(last, at(1, 21, 59)), ['out', 'out']);
    assert.deepStrictEqual(both(last, at(1, 22, 1)), ['in', 'in']);
});

test('night shift 22:00-06:00 closes across midnight', () => {
    assert.deepStrictEqual(both({ type: 'in', timestamp: at(1, 22) }, at(2, 6)), ['out', 'out']);
});

test('after out: automatic in waits for the cooldown', () => {
    const last = { type: 'out', timestamp: at(1, 18) };
    assert.strictEqual(R.decideClock(last, at(1, 18) + 59000, false, COOL), 'wait');
    assert.strictEqual(R.decideClock(last, at(1, 18) + 61000, false, COOL), 'in');
});

test('a record from the future cannot lock anyone out', () => {
    const now = at(1, 9);
    assert.deepStrictEqual(both({ type: 'out', timestamp: now + 5 * HOUR }, now), ['in', 'in']);
    assert.deepStrictEqual(both({ type: 'in', timestamp: now + 5 * HOUR }, now), ['out', 'out']);
    assert.deepStrictEqual(both({ type: 'in', timestamp: now + 400 * 24 * HOUR }, now), ['in', 'in']);
    assert.strictEqual(R.decideClock({ type: 'in', timestamp: now + 1000 }, now, false, COOL), 'wait');
});

test('unclosedIns flags only ins without a clock-out in time, without touching records', () => {
    const rec = (recordId, type, timestamp, employeeId = 'a') => Object.freeze({ recordId, type, timestamp, employeeId });
    const records = [
        rec(1, 'in', at(1, 9)),                                   // forgotten, followed by an in
        rec(2, 'in', at(2, 9)), rec(3, 'out', at(2, 18)),         // closed
        rec(4, 'in', at(3, 22)), rec(5, 'out', at(4, 6)),         // night shift
        rec(6, 'in', at(5, 9)), rec(7, 'out', at(6, 9)),          // closed too late
        rec(8, 'in', at(7, 9), 'b'),                              // still open, old
        rec(9, 'in', at(8, 9), 'c')                               // still open, recent
    ];
    assert.deepStrictEqual([...R.unclosedIns(records, at(8, 10))].sort(), [1, 6, 8]);
});

test('no AI verdict while the check is on is never none or real', () => {
    const s = (aiOn, hasVerdict, hasFrames, geometrySuspect = false) =>
        R.clockVerifyStatus({ aiOn, hasVerdict, hasFrames, geometrySuspect });
    assert.strictEqual(s(true, false, true), 'pending');
    assert.strictEqual(s(true, false, true, true), 'pending');
    assert.strictEqual(s(true, false, false), 'error_permanent');
    assert.strictEqual(s(true, false, false, true), 'suspect');
    assert.strictEqual(s(true, true, true), 'real');
    assert.strictEqual(s(true, true, true, true), 'suspect');
    assert.strictEqual(s(false, false, true), 'none');
    assert.strictEqual(s(false, false, false, true), 'none');
});

test('noFramesPatch sends waiting records to HR and keeps other verdicts', () => {
    assert.strictEqual(R.noFramesPatch('pending').verifyStatus, 'error_permanent');
    assert.strictEqual(R.noFramesPatch('error').verifyStatus, 'error_permanent');
    assert.deepStrictEqual(R.noFramesPatch('suspect'), { hasFrames: false });
    assert.deepStrictEqual(R.noFramesPatch(undefined), { hasFrames: false });
});

test('needsRealtimeGate', () => {
    assert.ok(R.needsRealtimeGate({ liveness: true, livenessMode: 'realtime' }));
    assert.ok(!R.needsRealtimeGate({ liveness: true, livenessMode: 'deferred' }));
    assert.ok(!R.needsRealtimeGate({ liveness: false, livenessMode: 'realtime' }));
});
