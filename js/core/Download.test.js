const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { SIZES, read, percent } = require('./Download.js');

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
