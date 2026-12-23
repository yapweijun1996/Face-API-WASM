/**
 * tms-roster.js
 * -------------
 * The weekly roster card on the Staff tab. employee.roster holds only the days that differ from the
 * person's usual hours: { 'YYYY-MM-DD': { workStart, workEnd } | 'off' }. The rules are in tms-rules.js.
 */
const TmsRoster = (() => {
    'use strict';

    const $ = (id) => document.getElementById(id);

    /** Day keys Monday to Sunday, `weeks` away from the week of `now`. */
    function weekDays(now, weeks) {
        return Array.from({ length: 7 }, (_, i) => {
            const d = new Date(now);
            d.setHours(12, 0, 0, 0);
            d.setDate(d.getDate() - (d.getDay() + 6) % 7 + weeks * 7 + i);
            return d;
        });
    }

    function mount({ db, i18n, toast, getSettings, onChange }) {
        const t = (key, vars) => i18n.t(key, vars);
        const { dayKey, shiftOn, isSchedule } = TmsRules;
        const locale = () => (i18n.lang === 'zh' ? 'zh-CN' : 'en-GB');
        const format = (d, options) => d.toLocaleDateString(locale(), options);
        const range = (s) => `${s.workStart}\u2060–\u2060${s.workEnd}`;
        let week = 0;
        let staff = [];

        const today = () => dayKey(Date.now());

        function label(shift) { return shift.off ? t('roster_off') : range(shift); }

        function cell(emp, d) {
            const key = dayKey(d);
            const shift = shiftOn(emp, key, getSettings());
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'roster-cell' + (shift.rostered ? ' set' : '') + (shift.off ? ' off' : '') + (key < today() ? ' past' : '');
            b.setAttribute('aria-label', `${emp.name}, ${format(d, { weekday: 'short', day: 'numeric', month: 'short' })}: ${label(shift)}`);
            (shift.off ? [t('roster_off')] : [shift.workStart, shift.workEnd]).forEach(line => {
                const s = document.createElement('span');
                s.textContent = line;
                b.append(s);
            });
            b.addEventListener('click', () => edit(emp, d));
            return b;
        }

        function row(className, name, cells) {
            const r = document.createElement('div');
            r.className = 'roster-row ' + className;
            const n = document.createElement('div');
            n.className = 'roster-name';
            n.textContent = name;
            r.append(n, ...cells);
            return r;
        }

        function render(employees) {
            if (employees) staff = employees;
            $('rosterCard').hidden = !staff.length;
            const days = weekDays(Date.now(), week);
            const short = { day: 'numeric', month: 'short' };
            $('rosterWeek').textContent = `${format(days[0], short)} – ${format(days[6], short)}`;
            $('rosterPrev').setAttribute('aria-label', t('roster_prev'));
            $('rosterNext').setAttribute('aria-label', t('roster_next'));
            $('rosterThisWeek').disabled = week === 0;
            $('rosterCopyBtn').disabled = dayKey(days[6]) < today();
            const heads = days.map(d => {
                const h = document.createElement('div');
                h.className = 'roster-day' + (dayKey(d) === today() ? ' today' : '');
                [format(d, { weekday: 'short' }), d.getDate()].forEach(line => {
                    const s = document.createElement('span');
                    s.textContent = line;
                    h.append(s);
                });
                return h;
            });
            $('rosterList').replaceChildren(row('head', '', heads), ...staff.map(emp => row('', emp.name, days.map(d => cell(emp, d)))));
        }

        async function save(changes, message) {
            try {
                await db.updateRosters(changes);
                await onChange();
                toast(message, 'ok');
            } catch (e) {
                toast(t('staff_update_fail', { msg: e.message }), 'err');
            }
        }

        /** Hours already in use, so that a shift is picked rather than typed again. */
        function knownShifts() {
            const found = new Map();
            const add = (s) => { if (isSchedule(s)) found.set(`${s.workStart}-${s.workEnd}`, { workStart: s.workStart, workEnd: s.workEnd }); };
            add(getSettings());
            staff.forEach(e => { add(e.schedule); Object.values(e.roster || {}).forEach(add); });
            return [...found].sort(([a], [b]) => (a < b ? -1 : 1));
        }

        async function edit(emp, d) {
            const key = dayKey(d);
            const settings = getSettings();
            const current = shiftOn(emp, key, settings);
            const usual = shiftOn({ schedule: emp.schedule }, key, settings);
            const known = knownShifts();
            const value = !current.rostered ? 'usual' : current.off ? 'off' : `${current.workStart}-${current.workEnd}`;
            const values = await TmsModal.form({
                title: `${emp.name} · ${format(d, { weekday: 'short', day: 'numeric', month: 'short' })}`,
                submitLabel: t('save'),
                fields: [
                    {
                        name: 'shift', type: 'select', label: t('roster_shift'), value,
                        options: [
                            ['usual', t('roster_usual', { hours: range(usual) })],
                            ['off', t('roster_off_option')],
                            ...known.map(([id, s]) => [id, range(s)]),
                            ['other', t('roster_other')]
                        ]
                    },
                    { name: 'workStart', type: 'time', label: t('work_start'), value: current.workStart, when: v => v.shift === 'other' },
                    { name: 'workEnd', type: 'time', label: t('work_end'), value: current.workEnd, when: v => v.shift === 'other' },
                    { name: 'rest', type: 'checkbox', label: t('roster_rest_of_week') }
                ],
                validate: (v) => {
                    if (v.shift !== 'other' || isSchedule(v)) return true;
                    toast(t('own_hours_invalid'), 'err');
                    return false;
                }
            });
            if (!values) return;
            const entry = values.shift === 'usual' ? null
                : values.shift === 'off' ? 'off'
                : values.shift === 'other' ? { workStart: values.workStart, workEnd: values.workEnd }
                : new Map(known).get(values.shift);
            const sunday = 6 - (d.getDay() + 6) % 7;
            const days = {};
            for (let i = 0; i <= (values.rest ? sunday : 0); i++) {
                const next = new Date(d);
                next.setDate(d.getDate() + i);
                days[dayKey(next)] = entry;
            }
            await save([{ id: emp.id, days }], t('roster_saved'));
        }

        async function copyPreviousWeek() {
            const from = weekDays(Date.now(), week - 1).map(dayKey);
            const to = weekDays(Date.now(), week).map(dayKey);
            const changes = staff.map(emp => {
                const roster = emp.roster || {};
                const days = {};
                to.forEach((key, i) => { if (key >= today()) days[key] = roster[from[i]] || null; });
                return { id: emp.id, days };
            });
            const replaces = staff.some(emp => to.some(key => key >= today() && (emp.roster || {})[key]));
            if (replaces && !await TmsModal.confirm({ title: t('roster_copy'), body: t('roster_copy_confirm'), okLabel: t('roster_copy_ok') })) return;
            await save(changes, t('roster_saved'));
        }

        const go = (to) => { week = to; render(); };
        $('rosterPrev').addEventListener('click', () => go(week - 1));
        $('rosterNext').addEventListener('click', () => go(week + 1));
        $('rosterThisWeek').addEventListener('click', () => go(0));
        $('rosterCopyBtn').addEventListener('click', copyPreviousWeek);
        /** Open one day of one person, e.g. to turn an absence into leave. */
        const editDay = (employeeId, key) => {
            const emp = staff.find(e => e.id === employeeId);
            if (emp) edit(emp, new Date(`${key}T12:00:00`));
        };
        return { render, editDay };
    }

    return { mount };
})();
