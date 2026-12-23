/**
 * tms-db.test.js
 * --------------
 * TmsDB.init() 防挂起测试：onblocked + upgradeTx abort。
 * node --test examples/TMS/js/tms-db.test.js
 */
const test = require('node:test');
const assert = require('node:assert');

// tmsDB 单例在 require 时创建，但构造器只做 this.db = null，不访问 indexedDB。
// 先提供一个 stub 避免模块顶层意外调用（实际不会，但防御）。
globalThis.indexedDB = {
    open: () => ({ onsuccess: null, onerror: null, onblocked: null, onupgradeneeded: null })
};
const { TmsDB } = require('./tms-db.js');

test('TmsDB init: onblocked 触发时 reject', async () => {
    let capturedReq;
    globalThis.indexedDB = {
        open: () => {
            capturedReq = { onsuccess: null, onerror: null, onblocked: null, onupgradeneeded: null };
            setTimeout(() => capturedReq.onblocked && capturedReq.onblocked(), 0);
            return capturedReq;
        }
    };
    const db = new TmsDB();
    await assert.rejects(() => db.init(), /blocked/);
});

test('TmsDB init: onupgradeneeded 事务 abort 触发时 reject', async () => {
    let capturedAbort;
    const fakeUpgradeTx = {
        get onabort() { return capturedAbort; },
        set onabort(fn) { capturedAbort = fn; },
        onerror: null,
        error: new Error('upgrade aborted')
    };
    globalThis.indexedDB = {
        open: () => {
            const req = { onsuccess: null, onerror: null, onblocked: null, onupgradeneeded: null };
            setTimeout(() => {
                if (req.onupgradeneeded) {
                    req.onupgradeneeded({
                        target: {
                            result: { objectStoreNames: { contains: () => true } },
                            transaction: fakeUpgradeTx
                        }
                    });
                }
                setTimeout(() => capturedAbort && capturedAbort(), 0);
            }, 0);
            return req;
        }
    };
    const db = new TmsDB();
    await assert.rejects(() => db.init(), /upgrade aborted/);
});

// ---------- against a real IndexedDB implementation ----------
const { IDBFactory, IDBKeyRange: KeyRange, IDBObjectStore: ObjectStore } = require('fake-indexeddb');
const R = require('./tms-rules.js');

async function openDb() {
    globalThis.indexedDB = new IDBFactory();
    globalThis.IDBKeyRange = KeyRange;
    const db = await new TmsDB().init();
    await db.saveEmployee({ id: 'a', name: 'Alice' });
    await db.saveEmployee({ id: 'b', name: 'Bob' });
    return db;
}
const allows = (type, manual = false) => (last) => R.decideClock(last, Date.now(), manual, 60000) === type;
const clock = (db, id, type, manual) => db.addClock({ employeeId: id, type }, allows(type, manual));

test('addClock: of two concurrent writers only one records', async () => {
    const db = await openDb();
    const other = await new TmsDB().init();
    const results = await Promise.all([clock(db, 'a', 'in'), clock(other, 'a', 'in')]);
    assert.deepStrictEqual(results.map(r => r.refused || 'saved').sort(), ['saved', 'stale']);
    assert.strictEqual((await db.getAllAttendance()).length, 1);
    assert.strictEqual((await clock(db, 'a', 'out', true)).record.type, 'out');
});

test('addClock: a deleted person is refused and nothing is written', async () => {
    const db = await openDb();
    await db.deleteEmployee('a', R.noFramesPatch);
    assert.deepStrictEqual(await clock(db, 'a', 'in'), { refused: 'gone' });
    assert.strictEqual((await db.getAllAttendance()).length, 0);
});

test('a write whose transaction aborts after the request succeeded is rejected', async () => {
    const db = await openDb();
    const add = ObjectStore.prototype.add;
    ObjectStore.prototype.add = function (...args) {
        const request = add.apply(this, args);
        const tx = this.transaction;
        request.addEventListener('success', () => tx.abort());
        return request;
    };
    try {
        await assert.rejects(() => db.addAttendance({ employeeId: 'a', type: 'in' }));
        await assert.rejects(() => clock(db, 'a', 'in'));
    } finally {
        ObjectStore.prototype.add = add;
    }
    assert.strictEqual((await db.getAllAttendance()).length, 0);
});

test('deleteEmployee removes the person and their frames, keeps every record', async () => {
    const db = await openDb();
    const add = async (employeeId, verifyStatus) => {
        const rec = await db.addAttendance({ employeeId, type: 'in', verifyStatus, hasFrames: true });
        await db.saveFrames(rec.recordId, ['data:x']);
        return rec.recordId;
    };
    const ids = [await add('a', 'pending'), await add('a', 'error'), await add('a', 'suspect'), await add('a', 'real')];
    const bob = await add('b', 'pending');
    await db.deleteEmployee('a', R.noFramesPatch);

    assert.deepStrictEqual((await db.getAllEmployees()).map(e => e.id), ['b']);
    const byId = new Map((await db.getAllAttendance()).map(r => [r.recordId, r]));
    assert.strictEqual(byId.size, 5);
    assert.deepStrictEqual(ids.map(id => byId.get(id).verifyStatus), ['error_permanent', 'error_permanent', 'suspect', 'real']);
    for (const id of ids) {
        assert.strictEqual(byId.get(id).hasFrames, false);
        assert.strictEqual(await db.getFrames(id), null);
        await db.saveFrames(id, ['late']);   // a clock finishing after the delete
        assert.strictEqual(await db.getFrames(id), null);
    }
    assert.strictEqual(byId.get(bob).verifyStatus, 'pending');
    assert.deepStrictEqual(await db.getFrames(bob), ['data:x']);
});

test('own hours are saved with the profile and given to the clock decision', async () => {
    const db = await openDb();
    const schedule = { workStart: '22:00', workEnd: '06:00' };
    await db.updateEmployeeProfile('a', { name: 'Alice', department: '', schedule });
    await db.updateEmployeeProfile('a', { name: 'Alice B', department: '' });   // not mentioned: kept
    let seen;
    await db.addClock({ employeeId: 'a', type: 'in' }, (last, stored) => { seen = stored.schedule; return { status: 'late' }; });
    assert.deepStrictEqual(seen, schedule);
    assert.strictEqual((await db.getAllAttendance())[0].status, 'late');
    await db.updateEmployeeProfile('a', { name: 'Alice B', department: '', schedule: null });
    assert.strictEqual((await db.getAllEmployees()).find(e => e.id === 'a').schedule, null);
});

test('updateRosters merges days, clears them with null, and keeps the profile', async () => {
    const db = await openDb();
    const night = { workStart: '22:00', workEnd: '06:00' };
    await db.updateRosters([{ id: 'a', days: { '2026-01-05': night, '2026-01-06': 'off' } }, { id: 'gone', days: { '2026-01-05': 'off' } }]);
    await db.updateRosters([{ id: 'a', days: { '2026-01-06': null, '2026-01-07': 'off' } }]);
    await db.updateEmployeeProfile('a', { name: 'Alice B', department: '', schedule: null });
    const all = await db.getAllEmployees();
    assert.strictEqual(all.length, 2);
    assert.deepStrictEqual(all.find(e => e.id === 'a').roster, { '2026-01-05': night, '2026-01-07': 'off' });
    assert.deepStrictEqual(all.find(e => e.id === 'b').roster, {});
});
