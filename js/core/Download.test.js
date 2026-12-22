const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const Download = require('./Download.js');
const { SIZES, read, percent } = Download;

test('SIZES: match the files that are served', () => {
    for (const [file, size] of Object.entries(SIZES)) {
        assert.strictEqual(fs.statSync(path.join(__dirname, '../..', file)).size, size, file);
    }
});

test('read: returns every byte and reports each piece', async () => {
    const stream = new ReadableStream({
        start(controller) {
            controller.enqueue(new Uint8Array([1, 2]));
            controller.enqueue(new Uint8Array([3]));
            controller.close();
        }
    });
    const pieces = [];
    const data = await read(new Response(stream), (n) => pieces.push(n));
    assert.deepStrictEqual([...data], [1, 2, 3]);
    assert.deepStrictEqual(pieces, [2, 1]);
});

test('percent: whole numbers, never above 100', () => {
    assert.strictEqual(percent(1, 3), 33);
    assert.strictEqual(percent(5, 3), 100);
});

/** A response that sends one byte every `every` ms, `count` times, then goes quiet or ends. */
const trickle = (every, count, ends) => async (_url, { signal }) => new Response(new ReadableStream({
    start(controller) {
        let sent = 0;
        const next = () => {
            if (sent++ < count) {
                controller.enqueue(new Uint8Array([1]));
                setTimeout(next, every);
            } else if (ends) controller.close();
        };
        signal.addEventListener('abort', () => controller.error(signal.reason));
        next();
    }
}));

test('get: a stalled download fails, a slow one that keeps moving does not', async (t) => {
    const before = Download.idleMs;
    t.after(() => { Download.idleMs = before; });
    Download.idleMs = 100;
    await assert.rejects(Download.get('x', () => {}, { fetchFn: trickle(10, 2, false) }), { name: 'TimeoutError' });
    // 10 pieces 30 ms apart take longer than idleMs in total.
    const data = await Download.get('x', () => {}, { fetchFn: trickle(30, 10, true) });
    assert.strictEqual(data.length, 10);
});
