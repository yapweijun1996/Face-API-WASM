'use strict';

const LIMITS = { blur: 120, dark: 70, glare: 0.005 };

/** A made-up receipt-like photo, optionally degraded. */
function photoSample(kind) {
    const page = makeCanvas(900, 1100, '#cfccc4');
    const g = page.getContext('2d');
    g.fillStyle = '#222';
    g.font = 'bold 46px sans-serif';
    g.fillText('SAMPLE RECEIPT', 80, 110);
    g.font = '28px sans-serif';
    for (let i = 0; i < 18; i++) {
        g.fillText(`Item ${i + 1}   made-up goods   ${(i * 7 + 3) % 40}.50`, 80, 190 + i * 46);
    }
    const out = makeCanvas(900, 1100);
    const o = out.getContext('2d');
    if (kind === 'blurry') o.filter = 'blur(5px)';
    if (kind === 'dark') o.filter = 'brightness(0.22)';
    o.drawImage(page, 0, 0);
    o.filter = 'none';
    if (kind === 'glare') {
        const spot = o.createRadialGradient(600, 420, 20, 600, 420, 190);
        spot.addColorStop(0, '#fff');
        spot.addColorStop(0.6, '#fff');
        spot.addColorStop(1, 'rgba(255,255,255,0)');
        o.fillStyle = spot;
        o.fillRect(0, 0, 900, 1100);
    }
    const flags = { blurry: kind === 'blurry', dark: kind === 'dark', glare: kind === 'glare' };
    return { images: [out], truth: flags };
}

function checkQuality([image]) {
    return withMats((keep) => {
        const full = keep(cv.imread(image));
        const scale = Math.min(1, 1000 / Math.max(full.cols, full.rows));
        const small = keep(new cv.Mat());
        cv.resize(full, small, new cv.Size(Math.round(full.cols * scale), Math.round(full.rows * scale)), 0, 0, cv.INTER_AREA);
        const gray = keep(new cv.Mat());
        cv.cvtColor(small, gray, cv.COLOR_RGBA2GRAY);
        const brightness = cv.mean(gray)[0];

        // Sharpness: spread of the Laplacian, after stretching contrast so dark is not mistaken for blurry.
        const stretched = keep(new cv.Mat());
        cv.normalize(gray, stretched, 0, 255, cv.NORM_MINMAX);
        const laplacian = keep(new cv.Mat());
        cv.Laplacian(stretched, laplacian, cv.CV_64F);
        const mean = keep(new cv.Mat());
        const deviation = keep(new cv.Mat());
        cv.meanStdDev(laplacian, mean, deviation);
        const sharpness = deviation.doubleAt(0, 0) ** 2;

        // Glare: sizeable patches of fully saturated pixels.
        const bright = keep(new cv.Mat());
        cv.threshold(gray, bright, 252, 255, cv.THRESH_BINARY);
        const contours = keep(new cv.MatVector());
        cv.findContours(bright, contours, keep(new cv.Mat()), cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
        const marked = copyCanvas(image);
        const g = marked.getContext('2d');
        const patches = [];
        let glare = 0;
        for (let i = 0; i < contours.size(); i++) {
            const contour = keep(contours.get(i));
            const share = cv.contourArea(contour) / (gray.rows * gray.cols);
            if (share < LIMITS.glare) continue;
            glare += share;
            const r = cv.boundingRect(contour);
            patches.push({ x: r.x / scale, y: r.y / scale, width: r.width / scale, height: r.height / scale });
        }
        patches.forEach((box) => drawBox(g, box, 'glare'));

        const flags = { blurry: sharpness < LIMITS.blur, dark: brightness < LIMITS.dark, glare: patches.length > 0 };
        const problems = [flags.blurry && 'blurry', flags.dark && 'too dark', flags.glare && 'has glare'].filter(Boolean);
        return {
            summary: problems.length ? `Retake: the photo ${problems.map((p) => (p === 'has glare' ? p : `is ${p}`)).join(' and ')}.` : 'Looks usable.',
            details: [
                `Sharpness ${Math.round(sharpness)} (below ${LIMITS.blur} counts as blurry)`,
                `Brightness ${Math.round(brightness)} of 255 (below ${LIMITS.dark} counts as too dark)`,
                `Washed-out patches cover ${(glare * 100).toFixed(1)}% of the image`
            ],
            views: [{ title: patches.length ? 'Photo with glare marked' : 'Photo', canvas: marked }],
            data: { flags, sharpness, brightness, glare }
        };
    });
}

lab({
    samples: [['Sample: good', 'good'], ['Sample: blurry', 'blurry'], ['Sample: dark', 'dark'], ['Sample: glare', 'glare']]
        .map(([label, kind]) => ({ label, make: () => photoSample(kind) })),
    run: checkQuality
});
