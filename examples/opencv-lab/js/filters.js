'use strict';

/** Flat shapes plus noise; `clean` is what a perfect filter would return. */
function noisySample() {
    const clean = makeCanvas(480, 360, '#b8c4cc');
    const g = clean.getContext('2d');
    g.fillStyle = '#2d4a63'; g.fillRect(50, 60, 170, 140);
    g.fillStyle = '#e7a23a'; g.beginPath(); g.arc(340, 140, 80, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#222'; g.font = 'bold 54px sans-serif'; g.fillText('SHARP EDGES', 50, 300);
    const noisy = copyCanvas(clean);
    const n = noisy.getContext('2d');
    const pixels = n.getImageData(0, 0, 480, 360);
    const random = seeded(3);
    for (let i = 0; i < pixels.data.length; i += 4) {
        const salt = random();
        const shift = (random() - 0.5) * 60;
        for (let c = 0; c < 3; c++) pixels.data[i + c] = salt < 0.02 ? 255 : salt > 0.98 ? 0 : pixels.data[i + c] + shift;
    }
    n.putImageData(pixels, 0, 0);
    return { images: [noisy], truth: { clean } };
}

/** Mean squared error to the clean sample, as PSNR in decibels (higher is closer). */
function psnr(a, b) {
    const x = a.getContext('2d').getImageData(0, 0, a.width, a.height).data;
    const y = b.getContext('2d').getImageData(0, 0, b.width, b.height).data;
    let sum = 0;
    for (let i = 0; i < x.length; i += 4) for (let c = 0; c < 3; c++) sum += (x[i + c] - y[i + c]) ** 2;
    return 10 * Math.log10((255 * 255 * 3 * x.length) / 4 / (sum || 1));
}

function filters([image], p) {
    return withMats((keep) => {
        const src = readRgb(keep, image);
        const k = p.size;
        const make = (fn) => { const out = keep(new cv.Mat()); fn(out); return matToCanvas(out); };
        const results = {
            Mean: make((o) => cv.blur(src, o, new cv.Size(k, k))),
            Gaussian: make((o) => cv.GaussianBlur(src, o, new cv.Size(k, k), 0)),
            Median: make((o) => cv.medianBlur(src, o, k)),
            Bilateral: make((o) => cv.bilateralFilter(src, o, k, p.sigma, p.sigma))
        };
        const truth = window.labState.truth;
        const scores = truth ? Object.fromEntries(Object.entries({ Noisy: image, ...results }).map(([n, c]) => [n, +psnr(c, truth.clean).toFixed(1)])) : null;
        return {
            summary: `Four filters with a ${k} x ${k} window.`,
            details: [
                'Mean and Gaussian average neighbours and soften edges; median removes speckles; bilateral keeps edges but leaves speckles.',
                ...(scores ? [`Closeness to the clean sample (PSNR, higher is better): ${Object.entries(scores).map(([n, v]) => `${n} ${v} dB`).join(', ')}.`] : [])
            ],
            views: [photoView('Input', image), ...Object.entries(results).map(([n, c]) => view(n, c))],
            data: { scores }
        };
    });
}

lab({
    controls: [
        { id: 'size', label: 'Window size', min: 3, max: 15, step: 2, value: 5 },
        { id: 'sigma', label: 'Bilateral strength', min: 10, max: 150, value: 60 }
    ],
    samples: [{ label: 'Sample: noisy shapes', make: noisySample }],
    run: filters
});
