/**
 * tms-db.js
 * ---------
 * TMS (Time Management System) 的本地存储层。
 *
 * 设计：
 * - IndexedDB (TMS_DB)：员工人脸数据 + 考勤打卡记录（结构化、可增长、二进制友好）
 * - localStorage (tms_settings)：少量、扁平的用户偏好（匹配阈值、打卡冷却时间等）
 *
 * 两个 store：
 *   employees   { id, name, department, schedule, roster, descriptors[][], meanDescriptor[], enrolledAt }
 *   attendance  { recordId(auto), employeeId, employeeName, type:'in'|'out', timestamp }
 */

const TMS_DB_NAME = 'TMS_DB';
const TMS_DB_VERSION = 2;          // v2：新增 attendance_frames store（延迟核验抓拍）
const STORE_EMPLOYEES = 'employees';
const STORE_ATTENDANCE = 'attendance';
// 打卡抓拍帧单独存这里（keyPath=recordId），供记录预览和延迟核验使用。
// 避免挂在考勤记录上拖慢 getAllAttendance —— 记录页/看板每次都 getAll，帧很重不该被一并反序列化。
const STORE_FRAMES = 'attendance_frames';

const SETTINGS_KEY = 'tms_settings';
const DEFAULT_SETTINGS = {
    matchThreshold: 0.32,       // 距离小于此值才认定为同一人（越小越严格）
    initialMatchConfidence: 80, // 首次确认员工身份所需置信度（百分比）
    lockedMatchConfidence: 60,  // 锁定后连续跟踪同一员工所需置信度（百分比）
    clockCooldownMs: 60000,     // 同一人两次打卡的最小间隔，避免连续误触发
    enrollCaptures: 12,         // 注册时采集的帧数
    workStart: '09:00',         // 上班时间
    workEnd: '18:00',           // 下班时间
    graceMin: 10,               // 迟到宽限（分钟）
    workDays: [1, 2, 3, 4, 5],  // days the usual hours are expected (0 = Sunday); used for absences only
    liveness: false,            // AI 视觉活体核验（MiniCPM-V via LM Studio）：默认关闭
    livenessMode: 'deferred',   // 'realtime'=打卡时阻塞送审；'deferred'=先打卡抓帧、HR 事后批量核验
    vlmReviewMode: 'batch6',     // 'batch6'=6张一起送；'session6'=逐张送+历史；'single6'=逐张独立送
    vlmFrameCount: 6,            // 每次 VLM 核验抓几张整帧，允许 3-6
    vlmFrameIntervalMs: 500,     // VLM 抓帧间隔，允许 500-3000ms
    autoRetry: false,           // 失败自动重试：LM Studio 健康恢复后后台自动补跑 error 记录
    verifyMaxAttempts: 3,       // 连续失败达此次数 → error_permanent，不再自动/批量重试
    autoRetryIntervalSec: 30,   // 自动重试健康轮询间隔（秒）
    showLivenessFrames: false,  // 是否在核验弹层展示送给 AI 的帧；false 仍会发送，只是不显示给终端用户
    livenessRealProb: 0.50,     // VLM「真人置信度」放行阈值（越大越严格）；务必用真实样本校准
    vlmEndpoint: 'http://127.0.0.1:6501/v1',   // LM Studio OpenAI 兼容前缀（端口随 LM Studio 设置改）
    vlmModel: 'minicpm-v-4.6',  // 已加载的视觉模型 id（LM Studio「API Model Identifier」）
    soundEnabled: true,         // 声音提示总控：打卡提示音 + 语音播报的总开关
    speakEnabled: true,         // 子项：打卡时语音播报员工姓名（Web Speech API），受 soundEnabled 约束
    speakVoiceURI: { en: '', zh: '' },  // 按 UI 语言分槽的 voiceURI；空字符串 = 该语言用浏览器默认
    theme: 'dark',              // 'dark' | 'light'
    keepPhotosDays: 0,          // clock photos older than this are removed; 0 = keep all
    lastBackupAt: 0             // when the last backup file was made on this device
};

class TmsDB {
    constructor() {
        this.db = null;
        // localStorage 持久化失败时的回调（如 Safari 隐私模式 / 配额满），
        // 由 UI 层赋值用来提示用户；不赋值则只 console.warn。
        this.onPersistError = null;
    }

    async init() {
        if (this.db) return this;
        return new Promise((resolve, reject) => {
            const req = indexedDB.open(TMS_DB_NAME, TMS_DB_VERSION);
            req.onerror = () => reject(req.error);
            req.onblocked = () => reject(new Error('IndexedDB open blocked by another connection'));
            req.onsuccess = () => { this.db = req.result; resolve(this); };
            req.onupgradeneeded = (e) => {
                const upgradeTx = e.target.transaction;
                if (upgradeTx) {
                    upgradeTx.onabort = () => reject(upgradeTx.error || new Error('IndexedDB upgrade transaction aborted'));
                    upgradeTx.onerror = () => reject(upgradeTx.error || new Error('IndexedDB upgrade transaction error'));
                }
                const db = e.target.result;
                if (!db.objectStoreNames.contains(STORE_EMPLOYEES)) {
                    db.createObjectStore(STORE_EMPLOYEES, { keyPath: 'id' });
                }
                if (!db.objectStoreNames.contains(STORE_ATTENDANCE)) {
                    const s = db.createObjectStore(STORE_ATTENDANCE, { keyPath: 'recordId', autoIncrement: true });
                    s.createIndex('employeeId', 'employeeId', { unique: false });
                    s.createIndex('timestamp', 'timestamp', { unique: false });
                }
                // v2：抓拍帧独立 store，key = 对应考勤记录的 recordId
                if (!db.objectStoreNames.contains(STORE_FRAMES)) {
                    db.createObjectStore(STORE_FRAMES, { keyPath: 'recordId' });
                }
            };
        });
    }

    _tx(store, mode) {
        return this.db.transaction(store, mode).objectStore(store);
    }

    _req(request) {
        return new Promise((resolve, reject) => {
            const tx = request.transaction;
            const done = () => resolve(request.result);
            // A write is stored only when its transaction commits, not when the request succeeds.
            if (tx && tx.mode === 'readwrite') tx.addEventListener('complete', done);
            else request.onsuccess = done;
            request.onerror = () => reject(request.error);
            // 事务被 abort（如 QuotaExceededError）时 request 可能不 reject，
            // 监听事务 abort/error，避免 await 永久挂起。
            if (tx) {
                tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
                tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction error'));
            }
        });
    }

    // ========== 员工 ==========

    async saveEmployee(emp) {
        await this.init();
        if (!emp || !emp.id) throw new Error('employee.id required');
        // 描述符统一存 Float32Array：结构化克隆按 4 字节/元素存，
        // 比普通 number 数组（8 字节/元素 + 对象开销）省一半以上空间。
        // FaceMatcher 读取时两种形式都兼容，旧记录无需迁移。
        const toF32 = (d) => (d instanceof Float32Array ? d : new Float32Array(d));
        const data = {
            id: String(emp.id),
            name: emp.name != null ? String(emp.name) : String(emp.id),
            department: emp.department || '',
            schedule: emp.schedule || null,     // own hours { workStart, workEnd }; null = company schedule
            roster: emp.roster || {},           // days that differ, see tms-roster.js
            descriptors: (emp.descriptors || []).map(toF32),
            meanDescriptor: emp.meanDescriptor ? toF32(emp.meanDescriptor) : null,
            photo: emp.photo || null,           // 注册时抓取的脸部缩略图（dataURL）
            capturedFrames: Array.isArray(emp.capturedFrames) ? emp.capturedFrames.filter(Boolean) : [],
            enrolledAt: emp.enrolledAt || Date.now()
        };
        await this._req(this._tx(STORE_EMPLOYEES, 'readwrite').put(data));
        return data;
    }

    async updateEmployeeProfile(id, patch) {
        await this.init();
        const employeeId = String(id);
        const nextName = String(patch && patch.name || '').trim();
        const nextDepartment = String(patch && patch.department || '').trim();
        if (!nextName) throw new Error('employee.name required');
        const current = await new Promise((resolve, reject) => {
            const tx = this.db.transaction(STORE_EMPLOYEES, 'readwrite');
            const store = tx.objectStore(STORE_EMPLOYEES);
            const getReq = store.get(employeeId);
            let updated = null;
            getReq.onsuccess = () => {
                const current = getReq.result;
                if (!current) {
                    tx.abort();
                    reject(new Error('employee not found'));
                    return;
                }
                current.name = nextName;
                current.department = nextDepartment;
                if (patch.schedule !== undefined) current.schedule = patch.schedule;
                updated = current;
                store.put(current);
            };
            getReq.onerror = () => reject(getReq.error);
            tx.oncomplete = () => resolve(updated);
            tx.onabort = () => {
                if (updated) reject(tx.error || new Error('IDB transaction aborted'));
            };
            tx.onerror = () => reject(tx.error || new Error('IDB transaction error'));
        });
        await this.updateAttendanceEmployeeName(employeeId, nextName);
        return current;
    }

    async updateEmployeeName(id, name) {
        const current = (await this.getAllEmployees()).find(emp => String(emp.id) === String(id));
        return this.updateEmployeeProfile(id, {
            name,
            department: current ? current.department : ''
        });
    }

    async getAllEmployees() {
        await this.init();
        return (await this._req(this._tx(STORE_EMPLOYEES, 'readonly').getAll())) || [];
    }

    /** Removes the person, their enrolment data and the captured frames of their records, all or nothing.
     *  Attendance records stay for payroll; framelessPatch(verifyStatus) says how each one is left. */
    async deleteEmployee(id, framelessPatch) {
        await this.init();
        const employeeId = String(id);
        return new Promise((resolve, reject) => {
            const tx = this.db.transaction([STORE_EMPLOYEES, STORE_ATTENDANCE, STORE_FRAMES], 'readwrite');
            tx.objectStore(STORE_EMPLOYEES).delete(employeeId);
            const frames = tx.objectStore(STORE_FRAMES);
            const req = tx.objectStore(STORE_ATTENDANCE).index('employeeId').openCursor(IDBKeyRange.only(employeeId));
            req.onsuccess = () => {
                const cur = req.result;
                if (!cur) return;
                frames.delete(cur.value.recordId);
                cur.update({ ...cur.value, ...framelessPatch(cur.value.verifyStatus) });
                cur.continue();
            };
            tx.oncomplete = () => resolve(true);
            tx.onabort = () => reject(tx.error || new Error('IDB transaction aborted'));
        });
    }

    /** Merge roster days, all or nothing. changes: [{ id, days: { 'YYYY-MM-DD': entry | null } }]; null clears a day. */
    async updateRosters(changes) {
        await this.init();
        return new Promise((resolve, reject) => {
            const tx = this.db.transaction(STORE_EMPLOYEES, 'readwrite');
            const store = tx.objectStore(STORE_EMPLOYEES);
            changes.forEach(({ id, days }) => {
                const req = store.get(String(id));
                req.onsuccess = () => {
                    if (!req.result) return;      // deleted in another tab
                    const roster = { ...req.result.roster };
                    Object.entries(days).forEach(([key, entry]) => { if (entry) roster[key] = entry; else delete roster[key]; });
                    store.put({ ...req.result, roster });
                };
            });
            tx.oncomplete = () => resolve();
            tx.onabort = () => reject(tx.error || new Error('IDB transaction aborted'));
        });
    }

    // ========== 考勤 ==========

    _attendanceRow(rec) {
        return {
            employeeId: String(rec.employeeId),
            employeeName: rec.employeeName || '',
            type: rec.type === 'out' ? 'out' : 'in',
            status: rec.status || 'ontime',     // ontime | late | early | overtime
            // 核验状态：none=无需核验(实时模式/关防伪) | pending=待AI核验 | real=AI判真人
            //          | suspect=AI疑似伪造,待人工复核 | reviewed=人工已复核无问题 | error=核验失败可重试
            verifyStatus: rec.verifyStatus || 'none',
            hasFrames: !!rec.hasFrames,
            verifyAttackType: rec.verifyAttackType || 'unknown',
            verifySpoofCues: Array.isArray(rec.verifySpoofCues) ? rec.verifySpoofCues.slice(0, 8) : [],
            verifyUncertain: !!rec.verifyUncertain,
            verifyVersion: rec.verifyVersion || '',
            verifyReviewMode: rec.verifyReviewMode || '',
            verifyFrameCount: Number.isFinite(Number(rec.verifyFrameCount)) ? Number(rec.verifyFrameCount) : null,
            verifyFrameTargetCount: Number.isFinite(Number(rec.verifyFrameTargetCount)) ? Number(rec.verifyFrameTargetCount) : null,
            verifyFrameIntervalMs: Number.isFinite(Number(rec.verifyFrameIntervalMs)) ? Number(rec.verifyFrameIntervalMs) : null,
            geometryScore: Number.isFinite(Number(rec.geometryScore)) ? Number(rec.geometryScore) : null,
            geometrySuspect: !!rec.geometrySuspect,
            geometryReason: rec.geometryReason || '',
            timestamp: rec.timestamp || Date.now()
        };
    }

    async addAttendance(rec) {
        await this.init();
        const data = this._attendanceRow(rec);
        const id = await this._req(this._tx(STORE_ATTENDANCE, 'readwrite').add(data));
        return { recordId: id, ...data };
    }

    /**
     * A clock from the camera page: the write itself decides, so two tabs cannot both clock and a
     * deleted person cannot be clocked. decide(lastRecord, employee) is asked inside the same
     * transaction and returns the fields that depend on it, or null to refuse.
     * @returns {{record}|{refused: 'gone'|'stale'}} resolved only once the transaction has committed
     */
    async addClock(rec, decide) {
        await this.init();
        const data = this._attendanceRow(rec);
        return new Promise((resolve, reject) => {
            const tx = this.db.transaction([STORE_EMPLOYEES, STORE_ATTENDANCE], 'readwrite');
            const attendance = tx.objectStore(STORE_ATTENDANCE);
            let result = { refused: 'gone' };
            const empReq = tx.objectStore(STORE_EMPLOYEES).get(data.employeeId);
            empReq.onsuccess = () => {
                if (!empReq.result) return;
                data.employeeName = empReq.result.name;   // may have been renamed in another tab
                const lastReq = attendance.index('employeeId').openCursor(IDBKeyRange.only(data.employeeId), 'prev');
                lastReq.onsuccess = () => {
                    const fields = decide(lastReq.result ? lastReq.result.value : null, empReq.result);
                    if (!fields) { result = { refused: 'stale' }; return; }
                    Object.assign(data, fields);
                    const addReq = attendance.add(data);
                    addReq.onsuccess = () => { result = { record: { recordId: addReq.result, ...data } }; };
                };
            };
            tx.oncomplete = () => resolve(result);
            tx.onabort = () => reject(tx.error || new Error('IDB transaction aborted'));
        });
    }

    // ===== 记录抓拍帧（独立 store）+ 核验状态更新 =====

    /** 存某条考勤记录的抓拍帧（dataURL[]）。frames 重，单独 store，按需读取。 */
    async saveFrames(recordId, frames) {
        await this.init();
        return new Promise((resolve, reject) => {
            const tx = this.db.transaction([STORE_ATTENDANCE, STORE_FRAMES], 'readwrite');
            const getReq = tx.objectStore(STORE_ATTENDANCE).get(recordId);
            getReq.onsuccess = () => {
                // The record may be gone, or its person deleted, since the clock was written.
                if (!getReq.result || getReq.result.hasFrames === false) return;
                tx.objectStore(STORE_FRAMES).put({ recordId, frames: frames || [] });
            };
            tx.oncomplete = () => resolve(true);
            tx.onabort = () => reject(tx.error || new Error('IDB transaction aborted'));
        });
    }

    async getFrames(recordId) {
        await this.init();
        const row = await this._req(this._tx(STORE_FRAMES, 'readonly').get(recordId));
        return row ? row.frames : null;
    }

    async deleteFrames(recordId) {
        await this.init();
        await this._req(this._tx(STORE_FRAMES, 'readwrite').delete(recordId));
        return true;
    }

    /** 更新某条考勤记录的核验结果。patch: {verifyStatus, verifyConfidence?, verifyReason?, verifiedAt?} */
    async updateAttendanceVerify(recordId, patch) {
        await this.init();
        return new Promise((resolve, reject) => {
            const tx = this.db.transaction(STORE_ATTENDANCE, 'readwrite');
            const store = tx.objectStore(STORE_ATTENDANCE);
            const getReq = store.get(recordId);
            let updated = null;
            getReq.onsuccess = () => {
                const rec = getReq.result;
                if (!rec) { tx.abort(); reject(new Error('record not found')); return; }
                Object.assign(rec, patch);
                updated = rec;
                store.put(rec);
            };
            getReq.onerror = () => reject(getReq.error);
            tx.oncomplete = () => resolve(updated);
            tx.onabort = () => { if (updated) reject(tx.error || new Error('IDB transaction aborted')); };
            tx.onerror = () => reject(tx.error || new Error('IDB transaction error'));
        });
    }

    async getAllAttendance() {
        await this.init();
        const all = (await this._req(this._tx(STORE_ATTENDANCE, 'readonly').getAll())) || [];
        return all.sort((a, b) => b.timestamp - a.timestamp);
    }

    /** 某员工最近一条打卡记录（用于判断下一次是 in 还是 out）
     *  用 employeeId 索引 + 游标只取最新一条，避免每次都 getAll+排序整个库。 */
    async getLastAttendance(employeeId) {
        await this.init();
        return new Promise((resolve, reject) => {
            const tx = this.db.transaction(STORE_ATTENDANCE, 'readonly');
            const req = tx.objectStore(STORE_ATTENDANCE).index('employeeId')
                .openCursor(IDBKeyRange.only(String(employeeId)), 'prev');
            req.onsuccess = () => {
                const cur = req.result;
                // 同一 employeeId 下索引按主键(recordId 自增)升序，prev 取到的是
                // 最大 recordId，即最近插入的一条。
                resolve(cur ? cur.value : null);
            };
            req.onerror = () => reject(req.error);
            // 与 _req 保持一致：事务被 abort 时（如 QuotaExceededError）req.onerror
            // 不一定触发，监听 tx.onabort 确保 Promise 不永久 pending。
            tx.onabort = () => reject(tx.error || new Error('IDB transaction aborted'));
            tx.onerror = () => reject(tx.error || new Error('IDB transaction error'));
        });
    }

    async clearAttendance() {
        await this.init();
        await this._req(this._tx(STORE_ATTENDANCE, 'readwrite').clear());
        await this._req(this._tx(STORE_FRAMES, 'readwrite').clear());   // 抓拍帧一并清掉
        return true;
    }

    /** 删除单条考勤记录 + 其抓拍帧（HR 复核判定为坏抓拍、需重拍时用）。 */
    async deleteAttendance(recordId) {
        await this.init();
        await this._req(this._tx(STORE_ATTENDANCE, 'readwrite').delete(recordId));
        await this._req(this._tx(STORE_FRAMES, 'readwrite').delete(recordId));
        return true;
    }

    async updateAttendanceEmployeeName(employeeId, employeeName) {
        await this.init();
        const id = String(employeeId);
        const name = String(employeeName || '');
        return new Promise((resolve, reject) => {
            const tx = this.db.transaction(STORE_ATTENDANCE, 'readwrite');
            const store = tx.objectStore(STORE_ATTENDANCE);
            const req = store.index('employeeId').openCursor(IDBKeyRange.only(id));
            req.onsuccess = () => {
                const cur = req.result;
                if (!cur) return;
                const rec = cur.value;
                rec.employeeName = name;
                cur.update(rec);
                cur.continue();
            };
            req.onerror = () => reject(req.error);
            tx.oncomplete = () => resolve(true);
            tx.onabort = () => reject(tx.error || new Error('IDB transaction aborted'));
            tx.onerror = () => reject(tx.error || new Error('IDB transaction error'));
        });
    }

    // ========== 设置 (localStorage) ==========

    getSettings() {
        try {
            const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
            return { ...DEFAULT_SETTINGS, ...raw };
        } catch {
            return { ...DEFAULT_SETTINGS };
        }
    }

    saveSettings(patch) {
        const next = { ...this.getSettings(), ...patch };
        try {
            // Safari 隐私模式 / 配额满时 setItem 会同步抛错，吞掉避免调用方崩溃。
            localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
        } catch (e) {
            console.warn('TMS: failed to persist settings', e);
            if (typeof this.onPersistError === 'function') this.onPersistError(e);
        }
        return next;
    }

    // ========== Backup, restore and retention (used by tms-backup.js) ==========

    /** Run `fn(tx)` in one transaction and resolve once it has committed. */
    async _run(stores, mode, fn) {
        await this.init();
        return new Promise((resolve, reject) => {
            const tx = this.db.transaction(stores, mode);
            let result;
            tx.oncomplete = () => resolve(result && result.value);
            tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
            try { result = fn(tx); }
            catch (e) { tx.abort(); reject(e); }
        });
    }

    async countEmployees() {
        await this.init();
        return this._req(this._tx(STORE_EMPLOYEES, 'readonly').count());
    }

    /** One consistent read, one item at a time: employees, then attendance, then frames (if wanted). */
    readAll({ employee, record, frames }) {
        return this._run([STORE_EMPLOYEES, STORE_ATTENDANCE, STORE_FRAMES], 'readonly', (tx) => {
            const walk = (store, visit, next) => {
                if (!visit) return;
                const req = tx.objectStore(store).openCursor();
                req.onsuccess = () => {
                    const cursor = req.result;
                    if (!cursor) { if (next) next(); return; }
                    try { visit(cursor.value); } catch (e) { console.error(e); tx.abort(); return; }
                    cursor.continue();
                };
            };
            walk(STORE_EMPLOYEES, employee, () => walk(STORE_ATTENDANCE, record, () => walk(STORE_FRAMES, frames)));
        });
    }

    /** What a restore merges into. Records are newest first. */
    async getMergeBase() {
        const employees = await this.getAllEmployees();
        const records = await this.getAllAttendance();
        const keys = await this._req(this._tx(STORE_FRAMES, 'readonly').getAllKeys());
        return { employees, records, frameIds: new Set(keys) };
    }

    addFrames(rows) {
        return this._run(STORE_FRAMES, 'readwrite', (tx) => {
            rows.forEach(row => tx.objectStore(STORE_FRAMES).add(row));
        });
    }

    deleteFramesMany(recordIds) {
        return this._run(STORE_FRAMES, 'readwrite', (tx) => {
            recordIds.forEach(id => tx.objectStore(STORE_FRAMES).delete(id));
        });
    }

    /** All or nothing. `add` never overwrites: a clash aborts the whole restore. */
    commitRestore({ employees, records, markFrames }) {
        return this._run([STORE_EMPLOYEES, STORE_ATTENDANCE], 'readwrite', (tx) => {
            employees.forEach(e => tx.objectStore(STORE_EMPLOYEES).add(e));
            const store = tx.objectStore(STORE_ATTENDANCE);
            records.forEach(r => store.add(r));
            markFrames.forEach(id => {
                const req = store.get(id);
                req.onsuccess = () => { if (req.result) store.put({ ...req.result, hasFrames: true }); };
            });
        });
    }

    /** Photos left without a record, e.g. by a restore that was interrupted. */
    sweepOrphanFrames() {
        return this._run([STORE_ATTENDANCE, STORE_FRAMES], 'readwrite', (tx) => {
            const records = tx.objectStore(STORE_ATTENDANCE).getAllKeys();
            records.onsuccess = () => {
                const known = new Set(records.result);
                const store = tx.objectStore(STORE_FRAMES);
                const frames = store.getAllKeys();
                frames.onsuccess = () => frames.result.filter(id => !known.has(id)).forEach(id => store.delete(id));
            };
        });
    }

    /** Remove the frames (not the records) before `cutoff`, except where `keep(record)`. */
    pruneFrames(cutoff, keep, dryRun) {
        return this._run([STORE_ATTENDANCE, STORE_FRAMES], dryRun ? 'readonly' : 'readwrite', (tx) => {
            const found = { photos: 0, records: 0 };
            const frames = tx.objectStore(STORE_FRAMES);
            const req = tx.objectStore(STORE_ATTENDANCE).index('timestamp')
                .openCursor(IDBKeyRange.upperBound(cutoff, true));
            req.onsuccess = () => {
                const cursor = req.result;
                if (!cursor) return;
                const rec = cursor.value;
                if (rec.hasFrames === false || keep(rec)) { cursor.continue(); return; }
                const get = frames.get(rec.recordId);
                get.onsuccess = () => {
                    const count = get.result ? (get.result.frames || []).length : 0;
                    found.photos += count;
                    if (count) found.records++;
                    if (!dryRun && get.result) {
                        frames.delete(rec.recordId);
                        cursor.update({ ...rec, hasFrames: false });
                    }
                    cursor.continue();
                };
            };
            return { value: found };
        });
    }
}

const tmsDB = new TmsDB();
if (typeof module !== 'undefined' && module.exports) module.exports = { TmsDB, tmsDB };
