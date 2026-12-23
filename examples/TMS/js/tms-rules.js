/**
 * tms-rules.js
 * ------------
 * Pure attendance rules (no DOM, no storage), shared by the page and Node tests.
 */
(function (root) {
    'use strict';

    const UNCLOSED_SHIFT_MS = 16 * 3600 * 1000;  // an "in" older than this was never clocked out
    const MIN_SHIFT_MS = 30 * 60 * 1000;         // no automatic "out" sooner than this after "in"
    const EARLY_OUT_DELAY_MS = 5000;             // the "out" button replaces the "in" button: ignore a late second tap
    const PRESENCE_GAP_MS = 3000;                // a face unseen for this long has left the view
    const HEALTH_RECHECK_MS = 30000;             // how often to re-probe an unreachable AI server

    const isUnclosed = (inTs, untilTs) => untilTs - inTs > UNCLOSED_SHIFT_MS;

    /**
     * What the next clock is for one employee, from their last stored record.
     * @returns {'in'|'out'|'wait'} 'wait' only for automatic clocks.
     */
    function decideClock(last, now, manual, cooldownMs) {
        if (!last) return 'in';
        // Distance, not age: a record from the future (device clock changed) cannot lock anyone out.
        const gap = Math.abs(now - last.timestamp);
        if (last.type === 'in') {
            if (gap > UNCLOSED_SHIFT_MS) return 'in';
            return !manual && gap < MIN_SHIFT_MS ? 'wait' : 'out';
        }
        return !manual && gap < cooldownMs ? 'wait' : 'in';
    }

    /** Whether to offer the manual "out" to someone already clocked in. */
    function canClockOutEarly(last, now, cooldownMs) {
        return !!last && last.type === 'in' && Math.abs(now - last.timestamp) >= EARLY_OUT_DELAY_MS
            && decideClock(last, now, true, cooldownMs) === 'out';
    }

    /** One walk over all records that decides which "in" each "out" closes. */
    function pairUp(records, now) {
        const open = new Map();
        const shifts = [];
        const missing = new Set();
        const shift = (r, end) => ({ employeeId: r.employeeId, employeeName: r.employeeName, start: r.timestamp, end });
        [...records].sort((a, b) => a.timestamp - b.timestamp || a.recordId - b.recordId).forEach(r => {
            const prev = open.get(r.employeeId);
            if (prev) {
                if (r.type === 'in' || isUnclosed(prev.timestamp, r.timestamp)) missing.add(prev.recordId);
                else shifts.push(shift(prev, r.timestamp));
            }
            if (r.type === 'in') open.set(r.employeeId, r);
            else open.delete(r.employeeId);
        });
        open.forEach(r => {
            if (isUnclosed(r.timestamp, now)) missing.add(r.recordId);
            else shifts.push(shift(r, null));
        });
        return { shifts, missing };
    }

    /** recordIds of "in" records with a missing clock-out. Derived on read; records are not changed. */
    const unclosedIns = (records, now) => pairUp(records, now).missing;

    /**
     * Worked shifts, paired over all records so that one may cross midnight or a month end. The caller
     * credits each to the day of its `start`. Unclosed shifts, orphan outs and replaced ins are left out.
     * @returns {{employeeId, employeeName, start, end}[]} end is null while still on duty
     */
    const pairShifts = (records, now) => pairUp(records, now).shifts;

    /** Worked time so far; never negative when the device clock was changed. */
    const shiftMs = (shift, now) => Math.max(0, (shift.end == null ? now : shift.end) - shift.start);

    const OVERTIME_AFTER_MIN = 30;

    /** Usable own hours: two different HH:MM times. */
    const isSchedule = (s) => !!s && [s.workStart, s.workEnd].every(v => /^([01]\d|2[0-3]):[0-5]\d$/.test(v))
        && s.workStart !== s.workEnd;

    /** An employee's usual hours: their own, or else the company's. */
    const scheduleOf = (emp, { workStart, workEnd }) =>
        ({ workStart, workEnd, ...(emp && isSchedule(emp.schedule) ? emp.schedule : {}) });

    /** A roster day: a rest day or that day's hours. Days not in the roster follow the usual hours. */
    const isRosterEntry = (v) => v === 'off' || isSchedule(v);

    /** Local calendar day as YYYY-MM-DD. */
    function dayKey(ts) {
        const d = new Date(ts);
        return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
    }

    /** The hours of the shift that starts on that day. A rest day keeps the usual hours, marked off. */
    function shiftOn(emp, key, settings) {
        const { workStart, workEnd } = scheduleOf(emp, settings);
        const entry = emp && emp.roster && emp.roster[key];
        const rostered = isRosterEntry(entry);
        return { workStart, workEnd, ...(isSchedule(entry) ? entry : {}), off: entry === 'off', rostered };
    }

    const ARRIVE_EARLY_MS = 3600000;

    /** The shift a clock-in belongs to: from halfway through the time off before it, at least 1 h early. */
    function shiftFor(inTs, emp, settings) {
        const shiftAt = (dayOffset) => {
            const day = new Date(inTs);
            day.setHours(12, 0, 0, 0);
            day.setDate(day.getDate() + dayOffset);
            const shift = shiftOn(emp, dayKey(day), settings);
            const [start, end] = [shift.workStart, shift.workEnd].map(hm => {
                const [h, m] = String(hm || '0:0').split(':').map(Number);
                return (h || 0) * 60 + (m || 0);
            });
            const at = (addDays, minutes) => {
                const d = new Date(day);
                d.setDate(d.getDate() + addDays);
                return d.setHours(0, minutes, 0, 0);
            };
            return { off: shift.off, start: at(0, start), end: at(end <= start ? 1 : 0, end) };
        };
        for (const dayOffset of [1, 0]) {
            const shift = shiftAt(dayOffset);
            const timeOff = shift.start - shiftAt(dayOffset - 1).end;
            if (inTs >= shift.start - Math.max(timeOff / 2, ARRIVE_EARLY_MS)) return shift;
        }
        return shiftAt(-1);
    }

    /**
     * Late, early, overtime or on time, against the shift the person clocked in for. Work on a rest day
     * is never late or early, and ends as overtime.
     * `last` is their previous record: it says which shift an "out" ends.
     */
    function clockStatus(type, ts, last, emp, settings) {
        const minute = Math.floor(ts / 60000) * 60000;
        const inTs = type === 'out' && last && last.type === 'in' ? last.timestamp : ts;
        const shift = shiftFor(inTs, emp, settings);
        if (shift.off) return type === 'in' ? 'ontime' : 'overtime';
        if (type === 'in') return minute > shift.start + (settings.graceMin || 0) * 60000 ? 'late' : 'ontime';
        if (minute < shift.end) return 'early';
        return minute > shift.end + OVERTIME_AFTER_MIN * 60000 ? 'overtime' : 'ontime';
    }

    /** Realtime AI mode: every clock must pass the blocking AI check. */
    const needsRealtimeGate = (settings) => !!settings.liveness && settings.livenessMode === 'realtime';

    /** verifyStatus of a new record. With the AI check on, no verdict never looks verified or unremarkable. */
    function clockVerifyStatus({ aiOn, hasVerdict, hasFrames, geometrySuspect }) {
        if (aiOn && !hasVerdict) {
            if (hasFrames) return 'pending';
            return geometrySuspect ? 'suspect' : 'error_permanent';   // nothing to send: HR decides
        }
        if (aiOn && geometrySuspect) return 'suspect';
        return hasVerdict ? 'real' : 'none';
    }

    /** Batch verification found no frames for a record. */
    function noFramesPatch(status) {
        return status === 'pending' || status === 'error'
            ? { verifyStatus: 'error_permanent', hasFrames: false }
            : { hasFrames: false };
    }

    const api = {
        UNCLOSED_SHIFT_MS, MIN_SHIFT_MS, PRESENCE_GAP_MS, HEALTH_RECHECK_MS,
        isUnclosed, decideClock, canClockOutEarly, unclosedIns, pairShifts, shiftMs, clockStatus, isSchedule, scheduleOf,
        isRosterEntry, dayKey, shiftOn, needsRealtimeGate, clockVerifyStatus, noFramesPatch
    };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.TmsRules = api;
})(typeof self !== 'undefined' ? self : this);
