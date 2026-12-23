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

    /** The hours one employee is judged by: their own, or else the company's. The grace is shared. */
    const scheduleOf = (emp, { workStart, workEnd, graceMin }) =>
        ({ workStart, workEnd, ...(emp && isSchedule(emp.schedule) ? emp.schedule : {}), graceMin });

    /** The scheduled shift a clock-in belongs to: from halfway through the time off before it. */
    function scheduledShift(inTs, workStart, workEnd) {
        const [startMin, endMin] = [workStart, workEnd].map(hm => {
            const [h, m] = String(hm || '0:0').split(':').map(Number);
            return (h || 0) * 60 + (m || 0);
        });
        const at = (dayOffset, minutes) => {
            const d = new Date(inTs);
            d.setDate(d.getDate() + dayOffset);
            return d.setHours(0, minutes, 0, 0);
        };
        const overnight = endMin <= startMin ? 1 : 0;
        const offMs = (startMin - endMin + (overnight ? 0 : 1440)) * 60000;
        const day = [1, 0].find(d => inTs >= at(d, startMin) - offMs / 2);
        const startDay = day === undefined ? -1 : day;
        return { start: at(startDay, startMin), end: at(startDay + overnight, endMin) };
    }

    /**
     * Late, early, overtime or on time, against the shift the person clocked in for.
     * `last` is their previous record: it says which shift an "out" ends.
     */
    function clockStatus(type, ts, last, { workStart, workEnd, graceMin }) {
        const minute = Math.floor(ts / 60000) * 60000;
        const inTs = type === 'out' && last && last.type === 'in' ? last.timestamp : ts;
        const shift = scheduledShift(inTs, workStart, workEnd);
        if (type === 'in') return minute > shift.start + (graceMin || 0) * 60000 ? 'late' : 'ontime';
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
        isUnclosed, decideClock, canClockOutEarly, unclosedIns, pairShifts, shiftMs, clockStatus, isSchedule, scheduleOf, needsRealtimeGate, clockVerifyStatus, noFramesPatch
    };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.TmsRules = api;
})(typeof self !== 'undefined' ? self : this);
