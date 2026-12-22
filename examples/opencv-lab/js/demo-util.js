/* Small helpers shared by the category pages. */
'use strict';

function read(keep, image, code) {
    const rgba = keep(cv.imread(image));
    if (code === undefined) return rgba;
    const out = keep(new cv.Mat());
    cv.cvtColor(rgba, out, code);
    return out;
}
const readRgb = (keep, image) => read(keep, image, cv.COLOR_RGBA2RGB);
const readGray = (keep, image) => read(keep, image, cv.COLOR_RGBA2GRAY);
const view = (title, what, extra) => ({ title, canvas: what instanceof HTMLCanvasElement ? what : matToCanvas(what), ...extra });
const photoView = (title, image, extra) => view(title, copyCanvas(image), extra);

/** Repeatable pseudo-random numbers, so samples are the same every time. */
function seeded(seed) {
    let s = seed;
    return () => (s = (s * 48271) % 2147483647) / 2147483647;
}

/** A busy made-up scene with plenty of corners and colours. */
function sceneSample(width = 640, height = 480, seed = 7) {
    const random = seeded(seed);
    const canvas = makeCanvas(width, height, '#d9d4c7');
    const g = canvas.getContext('2d');
    for (let i = 0; i < 70; i++) {
        g.fillStyle = `hsl(${Math.floor(random() * 360)} 60% ${25 + Math.floor(random() * 50)}%)`;
        const x = random() * width;
        const y = random() * height;
        const s = 14 + random() * 60;
        if (i % 3) g.fillRect(x, y, s, s * (0.4 + random()));
        else { g.beginPath(); g.arc(x, y, s / 2, 0, Math.PI * 2); g.fill(); }
    }
    g.fillStyle = '#111';
    g.font = 'bold 34px sans-serif';
    for (let i = 0; i < 8; i++) g.fillText('LAB' + Math.floor(random() * 900 + 100), random() * (width - 130), 40 + random() * (height - 60));
    return canvas;
}

function shapesPage() {
    const canvas = makeCanvas(640, 440, '#fff');
    const g = canvas.getContext('2d');
    g.fillStyle = '#222';
    g.fillRect(50, 60, 160, 120); // rectangle
    g.beginPath(); g.moveTo(330, 50); g.lineTo(420, 200); g.lineTo(240, 200); g.closePath(); g.fill(); // triangle
    g.beginPath(); g.arc(520, 120, 75, 0, Math.PI * 2); g.fill(); // circle
    g.beginPath(); // pentagon
    for (let i = 0; i < 5; i++) g.lineTo(140 + 80 * Math.sin(i * 2 * Math.PI / 5), 330 - 80 * Math.cos(i * 2 * Math.PI / 5));
    g.fill();
    g.fillRect(300, 270, 260, 110); // second rectangle
    return canvas;
}
const SHAPES = { count: 5, areas: [19200, 13500, 17671, 15217, 28600] };
