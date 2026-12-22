'use strict';

/** Text under uneven light. */
function unevenSample() {
    const canvas = makeCanvas(560, 380);
    const g = canvas.getContext('2d');
    const fade = g.createLinearGradient(0, 0, 560, 0);
    fade.addColorStop(0, '#f4f4f4');
    fade.addColorStop(1, '#5e5e5e');
    g.fillStyle = fade;
    g.fillRect(0, 0, 560, 380);
    g.fillStyle = '#141414';
    g.font = 'bold 34px sans-serif';
    for (let i = 0; i < 6; i++) g.fillText('THRESHOLD TEST 12345', 40, 60 + i * 56);
    return { images: [canvas] };
}

/** A block with holes and specks around it, for morphology. */
function speckSample() {
    const canvas = makeCanvas(480, 360, '#000');
    const g = canvas.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(120, 90, 240, 180);
    g.fillStyle = '#000';
    for (let i = 0; i < 6; i++) g.fillRect(150 + i * 33, 170, 4, 4); // holes
    g.fillStyle = '#fff';
    for (let i = 0; i < 12; i++) g.fillRect(20 + i * 38, 30 + (i % 2) * 290, 3, 3); // specks
    return { images: [canvas] };
}

function threshold([image], p) {
    return withMats((keep) => {
        const gray = readGray(keep, image);
        const binary = keep(new cv.Mat());
        const white = (m) => cv.countNonZero(m) / (m.rows * m.cols);
        const percent = (v) => `${(v * 100).toFixed(2)}%`;
        if (p.demo === 'threshold') {
            const fixed = keep(new cv.Mat());
            const otsu = keep(new cv.Mat());
            cv.threshold(gray, fixed, p.level, 255, cv.THRESH_BINARY);
            const level = cv.threshold(gray, otsu, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
            cv.adaptiveThreshold(gray, binary, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, cv.THRESH_BINARY, p.block, p.c);
            return {
                summary: `Otsu chose level ${level}.`,
                details: [`White share: fixed ${percent(white(fixed))}, Otsu ${percent(white(otsu))}, adaptive ${percent(white(binary))}.`],
                views: [view('Gray', gray), view(`Fixed at ${p.level}`, fixed), view('Otsu', otsu), view('Adaptive', binary)],
                data: { otsu: level, white: [white(fixed), white(otsu), white(binary)] }
            };
        }
        cv.threshold(gray, binary, 127, 255, cv.THRESH_BINARY);
        const kernel = keep(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(p.size, p.size)));
        const centre = new cv.Point(-1, -1);
        const results = [['Erode', cv.MORPH_ERODE], ['Dilate', cv.MORPH_DILATE], ['Open', cv.MORPH_OPEN], ['Close', cv.MORPH_CLOSE]].map(([name, op]) => {
            const out = keep(new cv.Mat());
            cv.morphologyEx(binary, out, op, kernel, centre, p.times);
            return { name, white: white(out), view: view(name, out) };
        });
        return {
            summary: `Morphology with a ${p.size} x ${p.size} brush, ${p.times} time(s).`,
            details: [`White share: input ${percent(white(binary))}, ${results.map((r) => `${r.name.toLowerCase()} ${percent(r.white)}`).join(', ')}.`, 'Open removes small white specks; close fills small black holes.'],
            views: [view('Input (black and white)', binary), ...results.map((r) => r.view)],
            data: { input: white(binary), ...Object.fromEntries(results.map((r) => [r.name, r.white])) }
        };
    });
}

lab({
    controls: [
        { id: 'demo', label: 'Demo', options: [['threshold', 'Threshold: fixed, Otsu, adaptive'], ['morph', 'Erode, dilate, open, close']] },
        { id: 'level', label: 'Fixed level', min: 0, max: 255, value: 127, show: ['threshold'] },
        { id: 'block', label: 'Adaptive window', min: 3, max: 99, step: 2, value: 31, show: ['threshold'] },
        { id: 'c', label: 'Adaptive offset', min: -20, max: 40, value: 10, show: ['threshold'] },
        { id: 'size', label: 'Brush size', min: 3, max: 21, step: 2, value: 5, show: ['morph'] },
        { id: 'times', label: 'Repeat', min: 1, max: 5, value: 1, show: ['morph'] }
    ],
    samples: [
        { label: 'Sample: uneven light', show: ['threshold'], make: unevenSample },
        { label: 'Sample: holes and specks', show: ['morph'], make: speckSample }
    ],
    run: threshold
});
