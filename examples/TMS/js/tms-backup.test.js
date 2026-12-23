/**
 * tms-backup.test.js
 * ------------------
 * Backup round trip, merge, rejected files, rollback and photo retention.
 * node --test examples/TMS/js/tms-backup.test.js
 */
const test = require('node:test');
const assert = require('node:assert');
require('fake-indexeddb/auto');

const { TmsDB } = require('./tms-db.js');
const Backup = require('./tms-backup.js');

const DAY = 86400000;
const NOW = Date.UTC(2026, 5, 30);
const IMG = 'data:image/jpeg;base64,/9j/AAAA';

let stored = {};
globalThis.localStorage = {
    getItem: (k) => (k in stored ? stored[k] : null),
    setItem: (k, v) => { stored[k] = String(v); }
};

/** A separate, empty device. */
async function device() {
    stored = {};
    globalThis.indexedDB = new IDBFactory();
    const db = new TmsDB();
    await db.init();
    return db;
}

const vector = (seed) => Float32Array.from({ length: 128 }, (_, i) => Math.sin(seed + i));
const staff = (db, id, name) => db.saveEmployee({
    id, name, department: 'Ops', schedule: { workStart: '22:00', workEnd: '06:00' }, roster: { '2026-01-05': 'off', '2026-01-06': { workStart: '06:00', workEnd: '14:00' } }, descriptors: [vector(1), vector(2)], meanDescriptor: vector(3),
    photo: IMG, capturedFrames: [IMG, IMG], enrolledAt: NOW - 100 * DAY
});
async function clock(db, employeeId, type, daysAgo, patch = {}) {
    const rec = await db.addAttendance({
        employeeId, employeeName: patch.employeeName || 'Alice', type,
        timestamp: NOW - daysAgo * DAY, hasFrames: true, ...patch
    });
    await db.saveFrames(rec.recordId, [IMG, IMG]);
    return rec.recordId;
}
async function dump(db) {
    const base = await db.getMergeBase();
    const records = [];
    for (const { recordId, ...rec } of base.records) records.push({ ...rec, frames: await db.getFrames(recordId) });
    return { employees: base.employees, records, frameRows: base.frameIds.size };
}
async function sample() {
    const db = await device();
    await staff(db, 'e1', 'Alice');
    await clock(db, 'e1', 'in', 2);
    const id = await clock(db, 'e1', 'out', 1);
    await db.updateAttendanceVerify(id, { verifyStatus: 'real', verifyConfidence: 0.9, verifiedAt: NOW });
    db.saveSettings({ workStart: '08:30', keepPhotosDays: 30, lastBackupAt: 5 });
    return db;
}
const fileOf = async (db, options) => (await Backup.createBackup(db, options)).blob;

test('round trip into an empty device is exact; a second restore adds nothing', async () => {
    const source = await sample();
    const before = await dump(source);
    const blob = await fileOf(source);
    const target = await device();
    assert.deepStrictEqual(await Backup.restoreBackup(target, blob), { employees: 1, records: 2, photos: 4 });
    assert.deepStrictEqual(await dump(target), before);
    assert.equal(target.getSettings().workStart, '08:30');
    assert.equal(target.getSettings().keepPhotosDays, 0, 'retention is never switched on by a file');
    assert.equal(target.getSettings().lastBackupAt, 0);
    assert.deepStrictEqual(await Backup.restoreBackup(target, blob), { employees: 0, records: 0, photos: 0 });
    assert.deepStrictEqual(await dump(target), before);
});

test('photos are optional, and a later full backup adds them', async () => {
    const source = await sample();
    const [without, full] = [await fileOf(source, { photos: false }), await fileOf(source)];
    const target = await device();
    await Backup.restoreBackup(target, without);
    assert.equal((await dump(target)).frameRows, 0);
    assert.equal((await dump(target)).records[0].hasFrames, false);
    assert.deepStrictEqual(await Backup.restoreBackup(target, full), { employees: 0, records: 0, photos: 4 });
    assert.equal((await dump(target)).records[0].hasFrames, true);
});

test('merge keeps what the device has, its settings, and the latest record stays latest', async () => {
    const blob = await fileOf(await sample());
    const target = await device();
    await staff(target, 'e1', 'Alice');
    await staff(target, 'e2', 'Bob');
    await clock(target, 'e1', 'in', 0.1);
    target.saveSettings({ workStart: '10:00' });
    assert.deepStrictEqual(await Backup.restoreBackup(target, blob), { employees: 0, records: 2, photos: 4 });
    assert.equal((await target.getLastAttendance('e1')).timestamp, NOW - 0.1 * DAY);
    assert.equal(target.getSettings().workStart, '10:00');
    assert.equal((await dump(target)).employees.length, 2);
    await clock(target, 'e1', 'out', 0);
    assert.equal((await target.getLastAttendance('e1')).timestamp, NOW);
});

test('an id that has another name here gets none of the file records', async () => {
    const blob = await fileOf(await sample());
    const target = await device();
    await staff(target, 'e1', 'Carol');
    const { plan } = await Backup.previewRestore(target, blob);
    assert.deepStrictEqual(plan.conflicts, [{ id: 'e1', deviceName: 'Carol', fileName: 'Alice' }]);
    assert.equal(plan.skipped, 2);
    assert.deepStrictEqual(await Backup.restoreBackup(target, blob), { employees: 0, records: 0, photos: 0 });
    assert.equal((await dump(target)).records.length, 0);
});

test('damaged, edited and hostile files are refused before anything is written', async () => {
    const good = (await (await fileOf(await sample())).text()).trimEnd().split('\n');
    const target = await device();
    const edit = (type, fn) => {
        const lines = [...good];
        const i = lines.findIndex(l => JSON.parse(l).t === type);
        const item = JSON.parse(lines[i]);
        fn(item.d || item);
        lines[i] = JSON.stringify(item);
        return lines;
    };
    const header = (patch) => [JSON.stringify({ ...JSON.parse(good[0]), ...patch }), ...good.slice(1)];
    const cases = {
        not_backup: [['hello'], [''], ['{"format":"other"}']],
        version: [header({ version: 2 })],
        cut_off: [good.slice(0, -1), [...good.slice(0, 4), good[4].slice(0, 20)]],
        counts: [good.filter((l, i) => i !== good.findIndex(x => x.includes('"t":"frames"')))],
        damaged: [
            [...good.slice(0, 4), good[4].slice(0, 20), ...good.slice(5)],
            [...good, good[2]],
            edit('employee', e => { e.descriptors[0].pop(); }),
            edit('employee', e => { e.descriptors[0][0] = null; }),
            edit('employee', e => { e.meanDescriptor[0] = 1e300; }),
            edit('employee', e => { e.photo = 'javascript:alert(1)'; }),
            edit('employee', e => { e.photo = 'https://example.com/x.png'; }),
            edit('employee', e => { e.capturedFrames = ['data:image/svg+xml;base64,PHN2Zz4=']; }),
            edit('employee', e => { e.name = { toString: 1 }; }),
            edit('employee', e => { e.schedule.workEnd = '<b>'; }),
            edit('employee', e => { e.schedule.extra = 1; }),
            edit('employee', e => { e.roster['2026-01-05'] = '<b>'; }),
            edit('employee', e => { e.roster.x = 'off'; }),
            edit('record', r => { r.type = 'sideways'; }),
            edit('record', r => { r.status = '"><img src=x onerror=alert(1)>'; }),
            edit('record', r => { r.verifyStatus = 'x" onclick="a'; }),
            edit('record', r => { r.timestamp = '1'; }),
            edit('frames', f => { f.frames = ['data:text/html;base64,AAAA']; }),
            edit('frames', f => { f.recordId = 999; })
        ]
    };
    for (const [code, files] of Object.entries(cases)) {
        for (const [i, lines] of files.entries()) {
            const blob = new Blob([lines.join('\n') + (code === 'cut_off' ? '' : '\n')]);
            await assert.rejects(Backup.restoreBackup(target, blob), { code }, `${code} #${i}`);
        }
    }
    assert.deepStrictEqual(await dump(target), { employees: [], records: [], frameRows: 0 });
});

test('unknown fields and a remote AI address are not restored', async () => {
    const lines = (await (await fileOf(await sample())).text()).trimEnd().split('\n').map(JSON.parse);
    for (const item of lines) {
        if (item.t === 'employee' || item.t === 'record') item.d.admin = true;
        if (item.t === 'settings') Object.assign(item.d, { vlmEndpoint: 'https://evil.example/v1', evil: 1, soundEnabled: 'yes' });
    }
    const target = await device();
    await Backup.restoreBackup(target, new Blob([lines.map(l => JSON.stringify(l)).join('\n')]));
    const data = await dump(target);
    assert.ok([...data.employees, ...data.records].every(item => !('admin' in item)));
    const settings = target.getSettings();
    assert.equal(settings.vlmEndpoint, 'http://127.0.0.1:6501/v1');
    assert.equal(settings.soundEnabled, true);
    assert.ok(!('evil' in settings));
});

test('a failure while writing leaves the data as it was', async () => {
    const blob = await fileOf(await sample());
    const target = await device();
    await staff(target, 'e2', 'Bob');
    await clock(target, 'e2', 'in', 3, { employeeName: 'Bob' });
    const before = await dump(target);
    const commit = target.commitRestore.bind(target);
    // The last item of the final transaction clashes, so the whole transaction aborts.
    target.commitRestore = (plan) => commit({ ...plan, records: [...plan.records, plan.records[0]] });
    await assert.rejects(Backup.restoreBackup(target, blob));
    assert.deepStrictEqual(await dump(target), before);
});

test('retention removes only old photos that nothing is waiting for', async () => {
    const db = await device();
    const old = {};
    for (const [i, verifyStatus] of ['none', 'real', 'reviewed', 'pending', 'suspect', 'error', 'error_permanent'].entries()) {
        old[verifyStatus] = await clock(db, 'e1', 'in', 40 + i, { verifyStatus });
    }
    const recent = await clock(db, 'e1', 'in', 5);
    const run = (options) => Backup.pruneOldPhotos(db, { now: NOW, ...options });
    assert.deepStrictEqual(await run({ days: 0 }), { photos: 0, records: 0 });
    assert.deepStrictEqual(await run({ days: 30, aiOn: true, dryRun: true }), { photos: 4, records: 2 });
    assert.equal((await dump(db)).frameRows, 8);
    assert.deepStrictEqual(await run({ days: 30, aiOn: false }), { photos: 6, records: 3 });
    for (const status of ['none', 'real', 'reviewed']) assert.equal(await db.getFrames(old[status]), null);
    for (const status of ['pending', 'suspect', 'error', 'error_permanent']) assert.ok(await db.getFrames(old[status]), status);
    assert.ok(await db.getFrames(recent));
    const records = await db.getAllAttendance();
    assert.equal(records.length, 8);
    assert.equal(records.filter(r => !r.hasFrames).length, 3);
});

test('a backup is due when never made or older than 7 days, and only with staff', () => {
    assert.equal(Backup.backupDue(0, 0, NOW), false);
    assert.equal(Backup.backupDue(0, 1, NOW), true);
    assert.equal(Backup.backupDue(NOW - 6 * DAY, 1, NOW), false);
    assert.equal(Backup.backupDue(NOW - 8 * DAY, 1, NOW), true);
});

test('work days in a backup must be a list of different weekdays', () => {
    const pick = (workDays) => Backup.pickSettings({ workDays }, { workDays: [1, 2, 3, 4, 5] });
    assert.deepStrictEqual(pick([1, 2, 6]), { workDays: [1, 2, 6] });
    [[7], [1, 1], 'x', { length: 1 }, [null], ['1']].forEach(bad => assert.deepStrictEqual(pick(bad), {}));
});
