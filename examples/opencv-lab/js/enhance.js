'use strict';

/** A scene squeezed into a narrow band of grey levels. */
function flatSample() {
    const scene = sceneSample(480, 360);
    const canvas = makeCanvas(480, 360);
    const g = canvas.getContext('2d');
    g.filter = 'grayscale(1) contrast(0.25) brightness(0.8)';
    g.drawImage(scene, 0, 0);
    return { images: [canvas] };
}

function histogram(keep, gray) {
    const list = keep(new cv.MatVector());
    list.push_back(gray);
    const hist = keep(new cv.Mat());
    cv.calcHist(list, [0], keep(new cv.Mat()), hist, [256], [0, 256]);
    const values = Array.from(hist.data32F);
    const canvas = makeCanvas(512, 200, '#fff');
    const g = canvas.getContext('2d');
    const top = Math.max(...values);
    g.fillStyle = '#2d4a63';
    values.forEach((v, i) => g.fillRect(i * 2, 200 - (v / top) * 195, 2, (v / top) * 195));
    const used = values.flatMap((v, i) => (v ? [i] : []));
    return { canvas, low: used[0], high: used[used.length - 1] };
}

function enhance([image], p) {
    return withMats((keep) => {
        const gray = readGray(keep, image);
        const equal = keep(new cv.Mat());
        const local = keep(new cv.Mat());
        cv.equalizeHist(gray, equal);
        const clahe = keep(new cv.CLAHE(p.clip, new cv.Size(p.tiles, p.tiles)));
        clahe.apply(gray, local);
        const results = [['Original', gray], ['Equalised', equal], ['CLAHE', local]].map(([name, mat]) => ({ name, mat, hist: histogram(keep, mat) }));
        const spread = (m) => {
            const mean = keep(new cv.Mat());
            const sd = keep(new cv.Mat());
            cv.meanStdDev(m, mean, sd);
            return +sd.doubleAt(0, 0).toFixed(1);
        };
        const contrast = results.map((r) => spread(r.mat));
        return {
            summary: `Contrast spread: original ${contrast[0]}, equalised ${contrast[1]}, CLAHE ${contrast[2]}.`,
            details: results.map((r) => `${r.name}: grey levels run from ${r.hist.low} to ${r.hist.high}.`),
            views: results.flatMap((r) => [view(r.name, r.mat), view(`${r.name} histogram`, r.hist.canvas)]),
            data: { contrast, ranges: results.map((r) => [r.hist.low, r.hist.high]) }
        };
    });
}

lab({
    controls: [
        { id: 'clip', label: 'CLAHE clip limit', min: 1, max: 10, step: 0.5, value: 2 },
        { id: 'tiles', label: 'CLAHE tiles per side', min: 2, max: 16, value: 8 }
    ],
    samples: [{ label: 'Sample: washed-out scene', make: flatSample }],
    run: enhance
});
