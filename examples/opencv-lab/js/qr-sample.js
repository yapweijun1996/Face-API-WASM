/* Draws the sample QR code (version 2, level M, byte mode, mask 0; up to 26 bytes).
   OpenCV.js can read QR codes but this build cannot create them. */
'use strict';

function qrModules(text) {
    const size = 25;
    const bytes = new TextEncoder().encode(text);
    const bits = [];
    const push = (value, length) => { for (let i = length - 1; i >= 0; i--) bits.push((value >> i) & 1); };
    push(4, 4);
    push(bytes.length, 8);
    bytes.forEach((b) => push(b, 8));
    push(0, 4);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    for (let i = 0; data.length < 28; i++) data.push(i % 2 ? 0x11 : 0xec);

    // Reed-Solomon: 16 error-correction bytes over GF(256).
    const multiply = (a, b) => {
        let out = 0;
        for (let i = 7; i >= 0; i--) out = ((out << 1) ^ ((out >> 7) * 0x11d)) ^ (((b >> i) & 1) * a);
        return out;
    };
    let generator = [1];
    for (let i = 0, root = 1; i < 16; i++, root = multiply(root, 2)) {
        generator = [...generator, 0].map((c, k) => c ^ (k ? multiply(generator[k - 1], root) : 0));
    }
    const rest = new Array(16).fill(0);
    data.forEach((byte) => {
        const factor = byte ^ rest.shift();
        rest.push(0);
        rest.forEach((_, k) => { rest[k] ^= multiply(generator[k + 1], factor); });
    });

    const grid = Array.from({ length: size }, () => new Array(size).fill(null));
    const set = (x, y, dark) => { if (x >= 0 && y >= 0 && x < size && y < size) grid[y][x] = dark ? 1 : 0; };
    const square = (cx, cy, reach, light) => {
        for (let dy = -reach; dy <= reach; dy++) {
            for (let dx = -reach; dx <= reach; dx++) {
                const ring = Math.max(Math.abs(dx), Math.abs(dy));
                set(cx + dx, cy + dy, !light.includes(ring));
            }
        }
    };
    for (let i = 8; i < size - 8; i++) { set(i, 6, i % 2 === 0); set(6, i, i % 2 === 0); }
    [[3, 3], [size - 4, 3], [3, size - 4]].forEach(([x, y]) => square(x, y, 4, [2, 4]));
    square(18, 18, 2, [1]);

    // Format information for level M, mask 0.
    const format = 0x5412;
    const bit = (i) => (format >> i) & 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6));
    set(8, 8, bit(7));
    set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, 1);

    // Data goes up and down in two-column strips from the right.
    const stream = [...data, ...rest];
    let n = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        for (let step = 0; step < size; step++) {
            const y = (right + 1) & 2 ? step : size - 1 - step;
            for (const x of [right, right - 1]) {
                if (grid[y][x] !== null) continue;
                const value = n < stream.length * 8 ? (stream[n >> 3] >> (7 - (n & 7))) & 1 : 0;
                grid[y][x] = value ^ ((x + y) % 2 === 0 ? 1 : 0);
                n++;
            }
        }
    }
    return grid;
}
