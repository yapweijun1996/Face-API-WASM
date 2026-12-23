/**
 * tms-backup.js
 * -------------
 * Backup, restore (merge only) and photo retention, plus the "Data" section that drives them.
 *
 * File format: one JSON object per line.
 *   {"format":"face-tms-backup","version":1,"createdAt":ms,"photos":bool,"counts":{employees,records,frames}}
 *   {"t":"employee","d":{...}}  {"t":"settings","d":{...}}  {"t":"record","d":{...}}
 *   {"t":"frames","d":{"recordId":n,"frames":[dataURL]}}
 *   {"t":"end"}                                   a file without it was cut off
 *
 * Restore is all-or-nothing as far as anyone can see: photos are staged under record ids that do not
 * exist yet, then staff and records are added in one final transaction. A failure removes the staged
 * photos; after a crash they are removed at the next start.
 */
(function (root) {
    'use strict';

    const Rules = typeof module !== 'undefined' && module.exports ? require('./tms-rules.js') : root.TmsRules;
    const FORMAT = 'face-tms-backup';
    const VERSION = 1;
    const DAY_MS = 86400000;
    const REMIND_AFTER_MS = 7 * DAY_MS;
    const MAX_LINE = 32 * 1024 * 1024;           // characters
    const FLUSH_CHARS = 4 * 1024 * 1024;         // backup: move text out of the JS heap this often
    const BATCH_CHARS = 8 * 1024 * 1024;         // restore: photos per transaction
    const ID_GAP = 1000000;                      // room for clocks made while a restore is running
    const LOCAL_SETTINGS = ['lastBackupAt', 'keepPhotosDays'];   // belong to this device, never restored
    const WAITING = ['pending', 'suspect', 'error', 'error_permanent'];

    // ---------- what a valid item looks like ----------
    const IMAGE = /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/]*={0,2}$/;
    const isImage = (v) => typeof v === 'string' && v.length <= 8 * 1024 * 1024 && IMAGE.test(v);
    const text = (max) => (v) => typeof v === 'string' && v.length <= max;
    const nonEmpty = (v) => text(200)(v) && v.length > 0;
    const token = (v) => typeof v === 'string' && /^[a-z_]{1,30}$/.test(v);
    const bool = (v) => typeof v === 'boolean';
    const num = (v) => Number.isFinite(v);
    const numOrNull = (v) => v === null || num(v);
    const time = (v) => num(v) && v >= 0 && v < 8.64e15;
    const oneOf = (...list) => (v) => list.includes(v);
    const listOf = (check, max) => (v) => Array.isArray(v) && v.length <= max && v.every(check);
    const descriptor = (v) => Array.isArray(v) && v.length === 128 && v.every(x => num(x) && num(Math.fround(x)));

    const hours = (v) => Rules.isSchedule(v) && Object.keys(v).length === 2;
    const roster = (v) => !!v && typeof v === 'object' && !Array.isArray(v) && Object.entries(v).every(([day, entry]) =>
        /^\d{4}-\d{2}-\d{2}$/.test(day) && (entry === 'off' || hours(entry)));

    const EMPLOYEE = {
        required: { id: nonEmpty, name: text(2000), descriptors: listOf(descriptor, 500) },
        optional: {
            department: text(2000), schedule: (v) => v === null || hours(v), roster,
            meanDescriptor: (v) => v === null || descriptor(v),
            photo: (v) => v === null || isImage(v), capturedFrames: listOf(isImage, 500), enrolledAt: time
        }
    };
    const RECORD = {
        required: { recordId: Number.isSafeInteger, employeeId: nonEmpty, type: oneOf('in', 'out'), timestamp: time },
        optional: {
            employeeName: text(2000), status: token, hasFrames: bool,
            verifyStatus: oneOf('none', 'real', 'reviewed', ...WAITING),
            verifyConfidence: numOrNull, verifyReason: text(100000), verifyAttempts: num,
            verifiedAt: time, reviewedAt: time, verifyAttackType: text(200),
            verifySpoofCues: listOf(text(2000), 100), verifyUncertain: bool, verifyVersion: text(200),
            verifyReviewMode: text(200), verifyFrameCount: numOrNull, verifyFrameTargetCount: numOrNull,
            verifyFrameIntervalMs: numOrNull, geometryScore: numOrNull, geometrySuspect: bool,
            geometryReason: text(10000)
        }
    };
    const FRAMES = { required: { recordId: Number.isSafeInteger, frames: listOf(isImage, 100) }, optional: {} };

    /** Copy only known fields. Returns null if a required one is bad; a bad optional one is null or dropped. */
    function pick(item, shape, strict) {
        if (!item || typeof item !== 'object') return null;
        const out = {};
        for (const [key, check] of Object.entries(shape.required)) {
            if (!check(item[key])) return null;
            out[key] = item[key];
        }
        for (const [key, check] of Object.entries(shape.optional)) {
            if (item[key] === undefined) continue;
            if (check(item[key])) out[key] = item[key];
            else if (strict) return null;
        }
        return out;
    }

    /** Settings worth restoring: known keys whose value fits. Anything else keeps the current value. */
    function pickSettings(source, defaults) {
        const range = (min, max) => (v) => num(v) && v >= min && v <= max;
        const clockTime = (v) => typeof v === 'string' && /^\d\d:\d\d$/.test(v);
        const rules = {
            matchThreshold: range(0, 1), initialMatchConfidence: range(70, 95), lockedMatchConfidence: range(45, 80),
            clockCooldownMs: range(0, DAY_MS), enrollCaptures: range(1, 50), workStart: clockTime, workEnd: clockTime,
            workDays: Rules.isWorkDays,
            livenessMode: oneOf('realtime', 'deferred'), vlmReviewMode: oneOf('batch6', 'session6', 'single6'),
            vlmFrameCount: range(3, 6), vlmFrameIntervalMs: range(500, 3000), livenessRealProb: range(0, 1),
            theme: oneOf('dark', 'light'),
            // Photos are sent to this address, so a file may only point it at this device.
            vlmEndpoint: (v) => text(300)(v) && /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d{1,5})?(\/[\w./-]*)?$/.test(v),
            speakVoiceURI: (v) => !!v && typeof v === 'object' && Object.values(v).every(text(500))
        };
        const out = {};
        for (const [key, fallback] of Object.entries(defaults)) {
            const v = source[key];
            if (v === undefined || LOCAL_SETTINGS.includes(key)) continue;
            const sameType = typeof v === typeof fallback && (typeof v !== 'number' || num(v)) && (typeof v !== 'string' || v.length <= 500);
            if (rules[key] ? rules[key](v) : sameType) {
                out[key] = key === 'speakVoiceURI' ? { en: String(v.en || ''), zh: String(v.zh || '') } : v;
            }
        }
        return out;
    }

    /** Photos of these records are still needed: AI check or HR review is outstanding. */
    function isWaiting(rec, aiOn) {
        const status = rec.verifyStatus || 'none';
        return WAITING.includes(status) || (!!aiOn && status === 'none');
    }

    const locked = (fn) => (root.navigator && root.navigator.locks
        ? root.navigator.locks.request('tms-data', fn) : fn());

    // ---------- backup ----------
    const plain = (d) => (d ? Array.from(d) : d);

    /** Build the backup from one consistent read of the database. */
    async function createBackup(db, { photos = true, now = Date.now() } = {}) {
        const blobs = [];
        let pending = [], size = 0, skipped = 0;
        const counts = { employees: 0, records: 0, frames: 0 };
        const recordIds = new Set();
        const push = (t, d) => {
            const line = JSON.stringify({ t, d }) + '\n';
            pending.push(line);
            size += line.length;
            if (size >= FLUSH_CHARS) { blobs.push(new Blob(pending)); pending = []; size = 0; }
        };
        const add = (t, count, item, shape) => {
            const clean = pick(item, shape, false);
            if (!clean) { skipped++; return false; }
            push(t, clean);
            counts[count]++;
            return true;
        };

        const settings = db.getSettings();
        LOCAL_SETTINGS.forEach(key => delete settings[key]);
        push('settings', settings);
        await db.readAll({
            employee: (e) => add('employee', 'employees', {
                ...e,
                descriptors: (e.descriptors || []).map(plain),
                meanDescriptor: plain(e.meanDescriptor),
                photo: isImage(e.photo) ? e.photo : null,
                capturedFrames: (e.capturedFrames || []).filter(isImage)
            }, EMPLOYEE),
            record: (r) => { if (add('record', 'records', r, RECORD)) recordIds.add(r.recordId); },
            frames: photos ? (row) => {
                if (!recordIds.has(row.recordId)) return;
                add('frames', 'frames', { recordId: row.recordId, frames: (row.frames || []).filter(isImage) }, FRAMES);
            } : null
        });

        const header = JSON.stringify({ format: FORMAT, version: VERSION, createdAt: now, photos: !!photos, counts }) + '\n';
        const blob = new Blob([header, ...blobs, ...pending, '{"t":"end"}\n'], { type: 'application/x-ndjson' });
        return { blob, counts, skipped };
    }

    // ---------- reading a file ----------
    class BackupError extends Error {
        constructor(code, line) {
            super(line ? `${code} (line ${line})` : code);
            this.code = code;
            this.line = line || 0;
        }
    }

    async function* readLines(blob) {
        const reader = blob.stream().getReader();
        const decoder = new TextDecoder('utf-8', { fatal: true });
        let parts = [], length = 0, n = 0;
        const decode = (chunk) => {
            try { return decoder.decode(chunk, { stream: !!chunk }); }
            catch { throw new BackupError('damaged', n + 1); }
        };
        for (;;) {
            const { value, done } = await reader.read();
            const pieces = (done ? decode() : decode(value)).split('\n');
            for (let i = 0; i < pieces.length; i++) {
                parts.push(pieces[i]);
                length += pieces[i].length;
                if (length > MAX_LINE) throw new BackupError('damaged', n + 1);
                if (i === pieces.length - 1) break;
                const line = parts.join('');
                parts = []; length = 0;
                yield { line, n: ++n };
            }
            if (done) break;
        }
        const rest = parts.join('');
        if (rest) yield { line: rest, n: ++n, unfinished: true };   // no newline: possibly half a line
    }

    const parse = ({ line, n, unfinished }) => {
        try { return JSON.parse(line); } catch { throw new BackupError(unfinished ? 'cut_off' : 'damaged', n); }
    };

    /**
     * Check the whole file. Returns everything except the photos themselves, of which only the
     * number per record is kept; onFrames gets the rows for the writing pass.
     */
    async function readBackup(blob, onFrames) {
        let header = null, ended = false, settings = null;
        const employees = [], records = [];
        const ids = new Set(), recordIds = new Set(), photos = new Map();
        const need = (ok, n) => { if (!ok) throw new BackupError('damaged', n); };
        const unique = (set, key, n) => { need(!set.has(key), n); set.add(key); };

        for await (const entry of readLines(blob)) {
            const { line, n } = entry;
            if (!header) {
                let h = null;
                try { h = JSON.parse(line); } catch { /* not ours */ }
                if (!h || h.format !== FORMAT) throw new BackupError('not_backup');
                if (h.version !== VERSION) throw new BackupError('version');
                need(time(h.createdAt) && h.counts, n);
                header = h;
                continue;
            }
            if (!line.trim()) continue;
            need(!ended, n);
            const item = parse(entry);
            need(item && typeof item === 'object', n);
            if (item.t === 'end') { ended = true; continue; }
            if (item.t === 'settings') {
                need(!settings && item.d && typeof item.d === 'object', n);
                settings = item.d;
            } else if (item.t === 'employee') {
                const emp = pick(item.d, EMPLOYEE, true);
                need(emp, n);
                unique(ids, emp.id, n);
                emp.descriptors = emp.descriptors.map(d => new Float32Array(d));
                if (emp.meanDescriptor) emp.meanDescriptor = new Float32Array(emp.meanDescriptor);
                employees.push(emp);
            } else if (item.t === 'record') {
                const rec = pick(item.d, RECORD, true);
                need(rec, n);
                unique(recordIds, rec.recordId, n);
                records.push(rec);
            } else if (item.t === 'frames') {
                const row = pick(item.d, FRAMES, true);
                need(row && recordIds.has(row.recordId) && !photos.has(row.recordId), n);
                photos.set(row.recordId, row.frames.length);
                if (onFrames) await onFrames(row, line.length);
            } else {
                need(false, n);
            }
        }
        if (!header) throw new BackupError('not_backup');
        if (!ended) throw new BackupError('cut_off');
        const { counts } = header;
        if (counts.employees !== employees.length || counts.records !== records.length || counts.frames !== photos.size) {
            throw new BackupError('counts');
        }
        return { createdAt: header.createdAt, settings: settings || {}, employees, records, photos };
    }

    // ---------- merge ----------
    const recordKey = (r) => JSON.stringify([r.employeeId, r.type, r.timestamp]);

    /**
     * What restoring `file` onto `base` (from db.getMergeBase) would add. Nothing existing is replaced.
     * New record ids keep "largest id of an employee = their latest record", which the clock relies on:
     * older history goes below the existing ids, newer records above them.
     */
    function planRestore(file, base) {
        const deviceStaff = new Map(base.employees.map(e => [e.id, e.name]));
        const deviceNames = new Map(), latest = new Map(), existing = new Map();
        let minId = 0, maxId = 0;
        for (const r of base.records) {                       // newest first
            if (!latest.has(r.employeeId)) {
                latest.set(r.employeeId, r.timestamp);
                deviceNames.set(r.employeeId, r.employeeName);
            }
            existing.set(recordKey(r), r);
            minId = Math.min(minId, r.recordId);
            maxId = Math.max(maxId, r.recordId);
        }
        for (const id of base.frameIds) { minId = Math.min(minId, id); maxId = Math.max(maxId, id); }
        deviceStaff.forEach((name, id) => deviceNames.set(id, name));

        const fileStaff = new Map(file.employees.map(e => [e.id, e.name]));
        const conflicts = new Map();
        const clash = (id, name) => {
            const mine = deviceNames.get(id);
            if (mine && name && mine !== name) conflicts.set(id, { id, deviceName: mine, fileName: name });
        };
        fileStaff.forEach((name, id) => clash(id, name));
        file.records.forEach(r => { if (!fileStaff.has(r.employeeId)) clash(r.employeeId, r.employeeName); });

        const employees = file.employees.filter(e => !deviceStaff.has(e.id) && !conflicts.has(e.id));
        const older = [], newer = [], frameIds = new Map(), markFrames = [];
        const seen = new Set();
        let skipped = 0, photos = 0;
        for (const r of [...file.records].sort((a, b) => a.timestamp - b.timestamp || a.recordId - b.recordId)) {
            if (conflicts.has(r.employeeId)) { skipped++; continue; }
            const key = recordKey(r);
            if (seen.has(key)) continue;
            seen.add(key);
            const count = file.photos.get(r.recordId) || 0;
            const mine = existing.get(key);
            if (mine) {
                if (!count) continue;
                if (!base.frameIds.has(mine.recordId)) { frameIds.set(r.recordId, mine.recordId); photos += count; }
                if (!mine.hasFrames) markFrames.push(mine.recordId);
            } else {
                const last = latest.get(r.employeeId);
                (last !== undefined && r.timestamp <= last ? older : newer).push(r);
                photos += count;
            }
        }

        let low = minId - older.length - 1, high = maxId + ID_GAP;
        const records = [...older.map(r => [r, ++low]), ...newer.map(r => [r, ++high])].map(([r, recordId]) => {
            const hasPhotos = file.photos.has(r.recordId);
            if (hasPhotos) frameIds.set(r.recordId, recordId);
            return { ...r, recordId, hasFrames: hasPhotos };
        });
        return {
            employees, records, frameIds, markFrames, photos,
            conflicts: [...conflicts.values()], skipped,
            emptyDevice: !base.employees.length && !base.records.length
        };
    }

    /** Check the file and say what restoring it would do. Writes nothing. */
    async function previewRestore(db, blob) {
        const file = await readBackup(blob);
        return { file, plan: planRestore(file, await db.getMergeBase()) };
    }

    function restoreBackup(db, blob) {
        return locked(async () => {
            const file = await readBackup(blob);
            await db.sweepOrphanFrames();
            const plan = planRestore(file, await db.getMergeBase());
            const staged = [];
            let batch = [], size = 0;
            const flush = async () => {
                if (!batch.length) return;
                await db.addFrames(batch);
                staged.push(...batch.map(row => row.recordId));
                batch = []; size = 0;
            };
            try {
                if (plan.frameIds.size) {
                    await readBackup(blob, async (row, length) => {
                        const recordId = plan.frameIds.get(row.recordId);
                        if (recordId === undefined) return;
                        batch.push({ recordId, frames: row.frames });
                        size += length;
                        if (size >= BATCH_CHARS) await flush();
                    });
                    await flush();
                }
                await db.commitRestore(plan);
            } catch (e) {
                await db.deleteFramesMany(staged).catch(() => {});   // else the next start removes them
                throw e;
            }
            const settings = plan.emptyDevice ? pickSettings(file.settings, db.getSettings()) : null;
            if (settings) db.saveSettings(settings);
            return { employees: plan.employees.length, records: plan.records.length, photos: plan.photos };
        });
    }

    // ---------- retention ----------
    /** Remove (or with dryRun, only count) clock photos older than `days`. 0 keeps everything. */
    function pruneOldPhotos(db, { days, aiOn, dryRun = false, now = Date.now() }) {
        if (!(days > 0)) return Promise.resolve({ photos: 0, records: 0 });
        return locked(() => db.pruneFrames(now - days * DAY_MS, (rec) => isWaiting(rec, aiOn), dryRun));
    }

    const backupDue = (lastBackupAt, staff, now) => staff > 0 && !(now - lastBackupAt < REMIND_AFTER_MS);

    // ---------- the "Data" section ----------
    function mount({ db, i18n, toast, onStaffChange }) {
        const $ = (id) => document.getElementById(id);
        const t = (key, vars) => i18n.t(key, vars);
        const keepSelect = $('keepPhotosSelect');
        const controls = ['backupBtn', 'restoreBtn', 'protectBtn', 'keepPhotosSelect'].map($);
        let lastPrune = 0;

        const busy = (message) => {
            controls.forEach(c => { c.disabled = !!message; });
            $('dataBusy').textContent = message || '';
        };
        const date = (ms) => new Date(ms).toLocaleString(i18n.lang === 'zh' ? 'zh-CN' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });
        const megabytes = (bytes) => (bytes / 1048576).toFixed(bytes < 10485760 ? 1 : 0);

        async function refresh() {
            const storage = navigator.storage || {};
            const staff = await db.countEmployees();
            let persisted = storage.persisted ? await storage.persisted() : false;
            // Ask once there is something to lose. Chrome decides silently; Firefox asks the person.
            if (!persisted && staff && storage.persist && !refresh.asked) {
                refresh.asked = true;
                persisted = await storage.persist();
            }
            const { lastBackupAt, keepPhotosDays } = db.getSettings();
            const used = storage.estimate ? (await storage.estimate()).usage : null;
            $('dataProtection').textContent = t(!storage.persisted ? 'data_protect_unknown' : persisted ? 'data_protected' : 'data_unprotected');
            $('protectBtn').hidden = persisted || !storage.persist;
            $('dataUsage').textContent = used == null ? t('data_usage_unknown') : t('data_usage', { mb: megabytes(used) });
            $('dataLastBackup').textContent = lastBackupAt ? t('data_last_backup', { date: date(lastBackupAt) }) : t('data_never_backup');
            keepSelect.value = String(keepPhotosDays);
            const due = backupDue(lastBackupAt, staff, Date.now());
            $('backupReminder').hidden = !due;
            $('backupReminderText').textContent = t(lastBackupAt ? 'data_reminder_old' : 'data_reminder_never');
        }
        const update = () => refresh().catch(e => console.warn('TMS: data status failed', e.message));

        async function prune() {
            const { keepPhotosDays, liveness } = db.getSettings();
            lastPrune = Date.now();
            try {
                await locked(() => db.sweepOrphanFrames());
                await pruneOldPhotos(db, { days: keepPhotosDays, aiOn: liveness });
            } catch (e) {
                console.warn('TMS: photo cleanup failed', e.message);
            }
        }
        const pruneDaily = () => { if (Date.now() - lastPrune >= DAY_MS) prune(); };

        async function backup() {
            busy(t('data_backing_up'));
            try {
                const { blob, counts, skipped } = await createBackup(db, { photos: $('backupPhotos').checked });
                const a = document.createElement('a');
                const d = new Date();
                const day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
                a.href = URL.createObjectURL(blob);
                a.download = `face-tms-backup-${day}.jsonl`;
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 60000);
                db.saveSettings({ lastBackupAt: Date.now() });
                toast(t(skipped ? 'data_backup_skipped' : 'data_backup_done', { n: counts.records, skipped }), skipped ? 'err' : 'ok');
            } catch (e) {
                console.error(e);
                toast(t('data_backup_fail', { msg: e.message }), 'err');
            }
            busy();
            update();
        }

        function paragraphs(lines) {
            const body = document.createElement('div');
            body.className = 'data-preview';
            lines.filter(Boolean).forEach(line => {
                const p = document.createElement('p');
                p.textContent = line;                  // names from the file are text, never markup
                body.appendChild(p);
            });
            return body;
        }

        function dialog(title, body, actions, options = {}) {
            const closed = TmsModal.open({ title, body, actions, ...options });
            $('appModal').firstElementChild.classList.add('data-dialog');
            return closed;
        }
        const closeAction = () => ({ label: t('close'), value: null, className: 'btn ghost' });

        const errorText = (e) => (e instanceof BackupError
            ? t('data_err_' + e.code, { line: e.line }) : t('data_err_other', { msg: e.message }));

        async function restore(blob) {
            busy(t('data_checking'));
            let preview;
            try {
                preview = await previewRestore(db, blob);
            } catch (e) {
                busy();
                await dialog(t('data_restore_fail'), paragraphs([errorText(e), t('data_unchanged')]), [closeAction()]);
                return;
            }
            busy();
            const { file, plan } = preview;
            const { keepPhotosDays } = db.getSettings();
            const photoCount = [...file.photos.values()].reduce((a, b) => a + b, 0);
            const settingsToo = plan.emptyDevice;
            const nothing = !plan.employees.length && !plan.records.length && !plan.photos && !settingsToo;
            const conflictLines = plan.conflicts.slice(0, 5).map(c => t('data_conflict_item', c));
            const body = paragraphs([
                t('data_preview_date', { date: date(file.createdAt) }),
                t('data_preview_file', { staff: file.employees.length, records: file.records.length, photos: photoCount }),
                t(nothing ? 'data_preview_nothing' : 'data_preview_new',
                    { staff: plan.employees.length, records: plan.records.length, photos: plan.photos }),
                plan.conflicts.length && t('data_conflict', { n: plan.conflicts.length, records: plan.skipped }),
                ...conflictLines,
                plan.conflicts.length > 5 && '…',
                t(settingsToo ? 'data_settings_yes' : 'data_settings_no'),
                settingsToo && file.settings.vlmEndpoint && !pickSettings(file.settings, db.getSettings()).vlmEndpoint && t('data_endpoint_skipped'),
                keepPhotosDays && plan.photos && t('data_preview_retention', { days: keepPhotosDays })
            ]);
            const ok = await dialog(t('data_preview_title'), body, nothing ? [closeAction()] : [
                { label: t('cancel'), value: false, className: 'btn ghost' },
                { label: t('data_restore_confirm'), value: true, className: 'btn' }
            ]);
            if (!ok) return;

            busy(t('data_restoring'));
            dialog(t('data_preview_title'), paragraphs([t('data_restoring')]), [], { backdropClose: false, escapeClose: false });
            $('appModal').querySelector('.modal-close').style.display = 'none';
            try {
                const added = await restoreBackup(db, blob);
                onStaffChange();                       // other tabs reload their staff
                busy();
                await dialog(t('data_restored_title'), paragraphs([t('data_restored', { staff: added.employees, records: added.records, photos: added.photos })]), [closeAction()]);
                location.reload();                     // staff, matcher and settings all start over
            } catch (e) {
                console.error(e);
                busy();
                await dialog(t('data_restore_fail'), paragraphs([errorText(e), t('data_unchanged')]), [closeAction()]);
                update();
            }
        }

        async function changeRetention() {
            const days = Number(keepSelect.value);
            if (days) {
                busy(t('data_counting'));
                let found;
                try {
                    found = await pruneOldPhotos(db, { days, aiOn: db.getSettings().liveness, dryRun: true });
                } catch (e) {
                    busy();
                    keepSelect.value = String(db.getSettings().keepPhotosDays);
                    toast(t('data_err_other', { msg: e.message }), 'err');
                    return;
                }
                busy();
                const ok = await dialog(t('data_keep_label'), paragraphs([
                    t('data_keep_confirm', { n: found.photos, days }), t('data_keep_note')
                ]), [
                    { label: t('cancel'), value: false, className: 'btn ghost' },
                    { label: t('data_keep_apply'), value: true, className: 'btn danger' }
                ]);
                keepSelect.focus();
                if (!ok) { keepSelect.value = String(db.getSettings().keepPhotosDays); return; }
            }
            db.saveSettings({ keepPhotosDays: days });
            if (days) { busy(t('data_counting')); await prune(); busy(); }
            update();
        }

        $('backupBtn').addEventListener('click', backup);
        $('restoreBtn').addEventListener('click', () => $('restoreInput').click());
        $('restoreInput').addEventListener('change', () => {
            const chosen = $('restoreInput').files[0];
            $('restoreInput').value = '';
            if (chosen) restore(chosen);
        });
        $('protectBtn').addEventListener('click', async () => {
            const granted = await navigator.storage.persist();
            toast(t(granted ? 'data_protected' : 'data_protect_refused'), granted ? 'ok' : 'err');
            update();
        });
        keepSelect.addEventListener('change', changeRetention);
        $('backupReminder').addEventListener('click', () => {
            document.querySelector('[data-tab="records"]').click();
            setTimeout(() => { $('dataCard').scrollIntoView(); $('backupBtn').focus({ preventScroll: true }); }, 100);
        });
        document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', update));
        i18n.onChange.push(update);
        document.addEventListener('visibilitychange', () => { if (!document.hidden) pruneDaily(); });
        setInterval(pruneDaily, 3600000);
        prune().then(update);
    }

    const api = {
        createBackup, readBackup, planRestore, previewRestore, restoreBackup, pruneOldPhotos,
        isWaiting, pickSettings, backupDue, BackupError, mount
    };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.TmsBackup = api;
})(typeof self !== 'undefined' ? self : this);
