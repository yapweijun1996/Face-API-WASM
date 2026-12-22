'use strict';

function swatchSample() {
    const canvas = makeCanvas(500, 300);
    const g = canvas.getContext('2d');
    const colours = [['#1f5aa6', 200], ['#e0a100', 150], ['#c0392b', 100], ['#2e8b57', 50]];
    let x = 0;
    colours.forEach(([c, w]) => { g.fillStyle = c; g.fillRect(x, 0, w, 300); x += w; });
    return { images: [canvas], truth: { colours: colours.map(([c, w]) => [c, w / 5]) } };
}

function dominant([image], p) {
    return withMats((keep) => {
        const rgb = readRgb(keep, image);
        const scale = Math.min(1, 200 / Math.max(rgb.cols, rgb.rows));
        const small = keep(new cv.Mat());
        cv.resize(rgb, small, new cv.Size(Math.round(rgb.cols * scale), Math.round(rgb.rows * scale)), 0, 0, cv.INTER_NEAREST);
        const samples = keep(cv.matFromArray(small.rows * small.cols, 3, cv.CV_32F, Array.from(small.data)));
        const labels = keep(new cv.Mat());
        const centres = keep(new cv.Mat());
        const stop = new cv.TermCriteria(cv.TermCriteria_EPS + cv.TermCriteria_MAX_ITER, 20, 0.5);
        cv.kmeans(samples, p.k, labels, stop, 4, cv.KMEANS_PP_CENTERS, centres);
        const counts = new Array(p.k).fill(0);
        labels.data32S.forEach((l) => counts[l]++);
        const found = counts.map((n, i) => ({
            hex: '#' + [0, 1, 2].map((c) => Math.round(centres.floatAt(i, c)).toString(16).padStart(2, '0')).join(''),
            share: (100 * n) / labels.rows,
            index: i
        })).filter((c) => c.share > 0).sort((a, b) => b.share - a.share);
        const bar = makeCanvas(600, 120);
        const g = bar.getContext('2d');
        let x = 0;
        found.forEach((c) => { g.fillStyle = c.hex; g.fillRect(x, 0, c.share * 6, 120); x += c.share * 6; });
        const reduced = keep(small.clone());
        for (let i = 0; i < labels.rows; i++) {
            const l = labels.data32S[i];
            for (let c = 0; c < 3; c++) reduced.data[i * 3 + c] = Math.round(centres.floatAt(l, c));
        }
        return {
            summary: `Main colour ${found[0].hex}, ${found[0].share.toFixed(0)}% of the image.`,
            details: found.map((c) => `${c.hex}: ${c.share.toFixed(1)}%`),
            views: [photoView('Input', image), view('Palette by share', bar), view(`Redrawn with ${p.k} colours`, reduced)],
            data: { found: found.map((c) => [c.hex, +c.share.toFixed(1)]) }
        };
    });
}

lab({
    controls: [{ id: 'k', label: 'Number of colours', min: 2, max: 8, value: 4 }],
    samples: [{ label: 'Sample: four colour bands', make: swatchSample }],
    run: dominant
});
