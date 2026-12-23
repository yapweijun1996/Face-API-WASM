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

// Shifts. Times are built in local time and assume a zone without DST (the app targets UTC+8):
// durations are epoch differences, so only the calendar-day labels below depend on the zone.
const rec = (recordId, type, timestamp, employeeId = 'a') =>
    Object.freeze({ recordId, type, timestamp, employeeId, employeeName: employeeId });
const worked = (records, now) => R.pairShifts(records, now)
    .map(s => [new Date(s.start).getDate(), R.shiftMs(s, now) / HOUR, s.end == null]);

test('normal day and a lunch break', () => {
    assert.deepStrictEqual(worked([rec(1, 'in', at(5, 9)), rec(2, 'out', at(5, 18))], at(6, 9)), [[5, 9, false]]);
    assert.deepStrictEqual(worked([rec(1, 'in', at(5, 9)), rec(2, 'out', at(5, 12)),
        rec(3, 'in', at(5, 13)), rec(4, 'out', at(5, 18))], at(6, 9)), [[5, 3, false], [5, 5, false]]);
});

test('an overnight shift belongs to the day of its clock-in, also over a month end', () => {
    assert.deepStrictEqual(worked([rec(1, 'in', at(5, 22)), rec(2, 'out', at(6, 6))], at(6, 9)), [[5, 8, false]]);
    const [s] = R.pairShifts([rec(1, 'in', at(31, 22)), rec(2, 'out', at(32, 6))], at(32, 9));
    assert.strictEqual(new Date(s.start).getMonth(), 0);
    assert.strictEqual(new Date(s.end).getMonth(), 1);
    assert.strictEqual(R.shiftMs(s, at(32, 9)), 8 * HOUR);
});

test('two consecutive ins: the later one is paired, the first earns nothing', () => {
    const records = [rec(1, 'in', at(5, 9)), rec(2, 'in', at(5, 10)), rec(3, 'out', at(5, 18))];
    assert.deepStrictEqual(worked(records, at(6, 9)), [[5, 8, false]]);
    assert.deepStrictEqual([...R.unclosedIns(records, at(6, 9))], [1]);
});

test('orphan out and unclosed shifts earn nothing', () => {
    assert.deepStrictEqual(worked([rec(1, 'out', at(5, 18))], at(6, 9)), []);
    assert.deepStrictEqual(worked([rec(1, 'in', at(5, 9))], at(6, 9)), []);
    assert.deepStrictEqual(worked([rec(1, 'in', at(5, 9)), rec(2, 'out', at(6, 9))], at(6, 10)), []);
});

test('a shift still running counts up to now', () => {
    assert.deepStrictEqual(worked([rec(1, 'in', at(5, 22))], at(6, 2)), [[5, 4, true]]);
});

test('a future record never gives negative time', () => {
    assert.deepStrictEqual(worked([rec(1, 'in', at(7, 9))], at(6, 9)), [[7, 0, true]]);
});

test('records arriving unsorted and from two people pair by time', () => {
    const records = [rec(4, 'out', at(6, 6)), rec(2, 'out', at(5, 18), 'b'), rec(3, 'in', at(5, 22)), rec(1, 'in', at(5, 9), 'b')];
    const got = R.pairShifts(records, at(6, 9)).map(s => [s.employeeId, R.shiftMs(s, at(6, 9)) / HOUR]);
    assert.deepStrictEqual(got.sort(), [['a', 8], ['b', 9]]);
});

const NIGHT = { workStart: '22:00', workEnd: '06:00', graceMin: 10 };
const DAY = { workStart: '09:00', workEnd: '18:00', graceMin: 10 };
const came = (settings, ts, emp) => R.clockStatus('in', ts, null, emp, settings);
const left = (settings, inTs, ts, emp) => R.clockStatus('out', ts, { type: 'in', timestamp: inTs }, emp, settings);

test('night schedule: late and early follow the shift, not the time of day', () => {
    assert.strictEqual(came(NIGHT, at(5, 21, 30)), 'ontime');
    assert.strictEqual(came(NIGHT, at(5, 22, 10)), 'ontime');
    assert.strictEqual(came(NIGHT, at(5, 22, 11)), 'late');
    assert.strictEqual(came(NIGHT, at(6, 0, 30)), 'late');
    assert.strictEqual(left(NIGHT, at(5, 22), at(5, 23)), 'early');
    assert.strictEqual(left(NIGHT, at(5, 22), at(6, 5, 59)), 'early');
    assert.strictEqual(left(NIGHT, at(5, 22), at(6, 6)), 'ontime');
    assert.strictEqual(left(NIGHT, at(6, 0, 30), at(6, 6, 30)), 'ontime');
    assert.strictEqual(left(NIGHT, at(5, 22), at(6, 6, 31)), 'overtime');
});

test('day schedule keeps its results, and overtime may pass midnight', () => {
    assert.strictEqual(came(DAY, at(5, 7)), 'ontime');
    assert.strictEqual(came(DAY, at(5, 9, 10)), 'ontime');
    assert.strictEqual(came(DAY, at(5, 9, 11)), 'late');
    assert.strictEqual(came(DAY, at(5, 20)), 'late');
    assert.strictEqual(left(DAY, at(5, 9), at(5, 17, 59)), 'early');
    assert.strictEqual(left(DAY, at(5, 9), at(5, 18, 30)), 'ontime');
    assert.strictEqual(left(DAY, at(5, 9), at(5, 18, 31)), 'overtime');
    assert.strictEqual(left(DAY, at(5, 9), at(6, 0, 30)), 'overtime');
});

test('a shift starting or ending at midnight', () => {
    const late = { workStart: '16:00', workEnd: '00:00', graceMin: 0 };
    assert.strictEqual(left(late, at(5, 16), at(5, 23, 30)), 'early');
    assert.strictEqual(left(late, at(5, 16), at(6, 0, 5)), 'ontime');
    const midnight = { workStart: '00:00', workEnd: '08:00', graceMin: 0 };
    assert.strictEqual(came(midnight, at(5, 23, 50)), 'ontime');
    assert.strictEqual(left(midnight, at(5, 23, 50), at(6, 7)), 'early');
    assert.strictEqual(left(midnight, at(5, 23, 50), at(6, 8)), 'ontime');
});

test('own hours decide for that person, others follow the company schedule', () => {
    const night = { schedule: { workStart: '22:00', workEnd: '06:00' } };
    assert.strictEqual(came(DAY, at(5, 22), night), 'ontime');
    assert.strictEqual(came(DAY, at(5, 22, 11), night), 'late');
    assert.strictEqual(left(DAY, at(5, 22), at(6, 6), night), 'ontime');
    for (const emp of [null, {}, { schedule: null }, { schedule: { workStart: '22:00' } }]) {
        assert.deepStrictEqual(R.scheduleOf(emp, DAY), { workStart: '09:00', workEnd: '18:00' });
    }
});

test('isSchedule needs two different valid times', () => {
    assert.ok(R.isSchedule({ workStart: '22:00', workEnd: '06:00' }));
    for (const s of [null, {}, { workStart: '', workEnd: '06:00' }, { workStart: '09:00', workEnd: '09:00' }, { workStart: '24:00', workEnd: '06:00' }]) {
        assert.ok(!R.isSchedule(s), JSON.stringify(s));
    }
});

// 2026-01-05 is a Monday: day, night, rest, morning, then usual hours.
const ROSTER = { roster: {
    '2026-01-05': { workStart: '09:00', workEnd: '18:00' },
    '2026-01-06': { workStart: '22:00', workEnd: '06:00' },
    '2026-01-07': 'off',
    '2026-01-08': { workStart: '06:00', workEnd: '14:00' }
}, schedule: { workStart: '10:00', workEnd: '19:00' } };

test('roster: each shift is judged by its own day', () => {
    assert.strictEqual(came(DAY, at(5, 9, 11), ROSTER), 'late');
    assert.strictEqual(left(DAY, at(5, 9), at(5, 18), ROSTER), 'ontime');
    assert.strictEqual(came(DAY, at(6, 21, 50), ROSTER), 'ontime');
    assert.strictEqual(came(DAY, at(7, 0, 30), ROSTER), 'late');               // still Tuesday's night shift
    assert.strictEqual(left(DAY, at(6, 22), at(7, 5), ROSTER), 'early');
    assert.strictEqual(left(DAY, at(6, 22), at(7, 6, 10), ROSTER), 'ontime');  // ends on the rest day
    assert.strictEqual(came(DAY, at(8, 5, 50), ROSTER), 'ontime');
    assert.strictEqual(came(DAY, at(8, 6, 15), ROSTER), 'late');
    assert.strictEqual(came(DAY, at(9, 10), ROSTER), 'ontime');                // not in the roster: own hours
    assert.strictEqual(came(DAY, at(9, 10, 11), ROSTER), 'late');
});

test('roster: work on a rest day is never late or early, and ends as overtime', () => {
    assert.strictEqual(came(DAY, at(7, 13), ROSTER), 'ontime');
    assert.strictEqual(left(DAY, at(7, 13), at(7, 15), ROSTER), 'overtime');
});

test('roster: arriving up to an hour early counts for the next shift even right after another one', () => {
    const tight = { roster: { '2026-01-05': { workStart: '22:00', workEnd: '06:00' }, '2026-01-06': { workStart: '06:00', workEnd: '14:00' } } };
    assert.strictEqual(came(DAY, at(6, 5, 50), tight), 'ontime');
    assert.strictEqual(came(DAY, at(6, 4, 30), tight), 'late');
});

test('roster: an unusable entry is ignored', () => {
    const emp = { roster: { '2026-01-05': { workStart: '25:00', workEnd: '06:00' } } };
    assert.deepStrictEqual(R.shiftOn(emp, '2026-01-05', DAY), { workStart: '09:00', workEnd: '18:00', off: false, rostered: false });
});

// ---- absences ----
const WEEK = { ...DAY, workDays: [1, 2, 3, 4, 5] };
const person = (extra) => ({ id: 'a', name: 'A', enrolledAt: at(1, 0), ...extra });
const clock = (id, type, ts) => ({ employeeId: id, type, timestamp: ts });
const START = clock('z', 'in', at(1, 0));           // the first record of the whole company
const missed = (emp, records, now, settings = WEEK) =>
    R.absences([emp], [START, ...records], settings, now).map(a => a.day.slice(-2) + (a.over ? '' : '?'));

test('absences: usual hours count on work days only', () => {
    // 2026-01-01 is a Thursday, the 5th a Monday
    assert.deepStrictEqual(missed(person(), [], at(6, 20)), ['01', '02', '05', '06']);
    assert.deepStrictEqual(missed(person(), [clock('a', 'in', at(2, 9)), clock('a', 'in', at(5, 13))], at(6, 20)), ['01', '06']);
    assert.deepStrictEqual(missed(person(), [], at(6, 20), { ...WEEK, workDays: [] }), []);
});

test('absences: not in yet after the grace, absent once the shift is over', () => {
    const emp = person({ enrolledAt: at(5, 0) });
    assert.deepStrictEqual(missed(emp, [], at(5, 9, 10)), []);
    assert.deepStrictEqual(missed(emp, [], at(5, 9, 11)), ['05?']);
    assert.deepStrictEqual(missed(emp, [], at(5, 18)), ['05']);
});

test('absences: the roster adds a weekend shift and excuses rest or leave', () => {
    const roster = { '2026-01-03': { workStart: '22:00', workEnd: '06:00' }, '2026-01-05': 'off' };
    const emp = person({ enrolledAt: at(3, 0), roster });
    assert.deepStrictEqual(missed(emp, [], at(4, 5)), ['03?']);
    assert.deepStrictEqual(missed(emp, [], at(6, 8)), ['03']);
    assert.deepStrictEqual(missed(emp, [clock('a', 'in', at(4, 0, 30))], at(6, 8)), []);     // late, but came
});

test('absences: nothing before enrolment or the first record, nor beyond two months', () => {
    assert.deepStrictEqual(missed(person({ enrolledAt: at(5, 14) }), [], at(6, 20)), ['06']);
    assert.deepStrictEqual(R.absences([person()], [], WEEK, at(6, 20)), []);
    assert.deepStrictEqual(R.absences([person()], [clock('z', 'in', at(6, 8))], WEEK, at(6, 20)).map(a => a.day), ['2026-01-06']);
    const later = R.absences([person()], [START], WEEK, new Date(2026, 5, 30, 20).getTime());
    assert.strictEqual(later[0].day, '2026-04-29');
});
