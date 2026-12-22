'use strict';

function tiltedSample(degrees) {
    const page = makeCanvas(900, 900, '#f7f5ef');
    const g = page.getContext('2d');
    g.translate(450, 450);
    g.rotate((degrees * Math.PI) / 180);
    g.fillStyle = '#222';
    g.font = '30px sans-serif';
    for (let i = 0; i < 12; i++) g.fillText(`Sample line ${i + 1}: made-up words to straighten.`, -300, -270 + i * 50);
    return { images: [page], truth: { angle: degrees } };
}

/** How sharply ink falls into rows when the mask is rotated by `angle` degrees. */
function rowScore(mask, angle) {
    return withMats((keep) => {
        const matrix = keep(cv.getRotationMatrix2D(new cv.Point(mask.cols / 2, mask.rows / 2), angle, 1));
        const turned = keep(new cv.Mat());
        cv.warpAffine(mask, turned, matrix, new cv.Size(mask.cols, mask.rows), cv.INTER_LINEAR);
        const rows = keep(new cv.Mat());
        cv.reduce(turned, rows, 1, cv.REDUCE_SUM, cv.CV_32F);
        const sums = rows.data32F;
        let score = 0;
        for (let i = 1; i < sums.length; i++) score += (sums[i] - sums[i - 1]) ** 2;
        return score;
    });
}

function straighten([image]) {
    return withMats((keep) => {
        const source = keep(cv.imread(image));
        const gray = keep(new cv.Mat());
        cv.cvtColor(source, gray, cv.COLOR_RGBA2GRAY);
        const scale = Math.min(1, 700 / Math.max(gray.cols, gray.rows));
        cv.resize(gray, gray, new cv.Size(Math.round(gray.cols * scale), Math.round(gray.rows * scale)), 0, 0, cv.INTER_AREA);
        const ink = keep(new cv.Mat());
        cv.adaptiveThreshold(gray, ink, 255, cv.ADAPTIVE_THRESH_MEAN_C, cv.THRESH_BINARY_INV, 31, 15);
        // A square mask with a margin, so rotating never cuts ink off.
        const side = Math.ceil(Math.hypot(ink.cols, ink.rows));
        const top = (side - ink.rows) >> 1;
        const left = (side - ink.cols) >> 1;
        const square = keep(new cv.Mat());
        cv.copyMakeBorder(ink, square, top, side - ink.rows - top, left, side - ink.cols - left, cv.BORDER_CONSTANT, new cv.Scalar(0));
        const inkPixels = cv.countNonZero(ink);

        let correction = 0;
        if (inkPixels > 50) {
            let best = -1;
            const search = (from, to, step) => {
                for (let a = from; a <= to + 1e-9; a += step) {
                    const score = rowScore(square, a);
                    if (score > best) { best = score; correction = a; }
                }
            };
            search(-45, 45, 1);
            search(correction - 1, correction + 1, 0.1);
        }

        // Rotate the original on a canvas large enough to keep the corners.
        const radians = (correction * Math.PI) / 180;
        const cos = Math.abs(Math.cos(radians));
        const sin = Math.abs(Math.sin(radians));
        const width = Math.round(source.cols * cos + source.rows * sin);
        const height = Math.round(source.cols * sin + source.rows * cos);
        const matrix = keep(cv.getRotationMatrix2D(new cv.Point(source.cols / 2, source.rows / 2), correction, 1));
        matrix.doublePtr(0, 2)[0] += (width - source.cols) / 2;
        matrix.doublePtr(1, 2)[0] += (height - source.rows) / 2;
        const out = keep(new cv.Mat());
        cv.warpAffine(source, out, matrix, new cv.Size(width, height), cv.INTER_CUBIC, cv.BORDER_REPLICATE);

        // OpenCV rotates counter-clockwise for positive angles, so the correction equals the clockwise tilt.
        const tilt = Math.round(correction * 10) / 10 || 0;
        let summary = 'The text is already level.';
        if (inkPixels <= 50) summary = 'No text found, so nothing was rotated.';
        else if (tilt) summary = `The text was tilted ${Math.abs(tilt).toFixed(1)}° ${tilt > 0 ? 'clockwise' : 'counter-clockwise'} and has been straightened.`;
        return {
            summary,
            views: [{ title: 'Original', canvas: copyCanvas(image) }, { title: 'Straightened', canvas: matToCanvas(out) }],
            data: { angle: tilt }
        };
    });
}

lab({
    samples: [
        { label: 'Sample: tilted right', make: () => tiltedSample(7) },
        { label: 'Sample: tilted left', make: () => tiltedSample(-13.5) }
    ],
    run: straighten
});
