'use strict';

function formSample() {
    const page = makeCanvas(900, 1100, '#fbfaf6');
    const g = page.getContext('2d');
    g.fillStyle = '#1b1b1b';
    g.font = 'bold 36px sans-serif';
    g.fillText('SAMPLE AGREEMENT', 80, 100);
    g.font = '22px sans-serif';
    for (let i = 0; i < 12; i++) g.fillText('This made-up text only fills the page for a detection test.', 80, 180 + i * 42);
    g.fillText('Signature:', 80, 900);
    g.fillRect(200, 905, 320, 2);

    g.strokeStyle = '#1d2a8a';
    g.lineWidth = 4;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(230, 885);
    g.bezierCurveTo(260, 790, 290, 800, 280, 870);
    g.bezierCurveTo(275, 920, 320, 840, 340, 850);
    g.bezierCurveTo(360, 860, 345, 895, 375, 870);
    g.bezierCurveTo(400, 840, 410, 885, 430, 862);
    g.bezierCurveTo(450, 840, 460, 880, 500, 835);
    g.stroke();

    g.strokeStyle = g.fillStyle = 'rgba(205,25,35,0.85)';
    g.lineWidth = 7;
    g.beginPath();
    g.arc(690, 830, 100, 0, Math.PI * 2);
    g.stroke();
    g.textAlign = 'center';
    g.font = 'bold 34px sans-serif';
    g.fillText('SAMPLE', 690, 822);
    g.font = '24px sans-serif';
    g.fillText('NOT REAL', 690, 860);
    return {
        images: [page],
        truth: { stamp: { x: 587, y: 727, width: 206, height: 206 }, signature: { x: 228, y: 805, width: 274, height: 90 } }
    };
}

function findMarks([image]) {
    return withMats((keep) => {
        const source = keep(cv.imread(image));
        const scale = Math.min(1, 1000 / Math.max(source.cols, source.rows));
        const small = keep(new cv.Mat());
        cv.resize(source, small, new cv.Size(Math.round(source.cols * scale), Math.round(source.rows * scale)), 0, 0, cv.INTER_AREA);
        const rgb = keep(new cv.Mat());
        cv.cvtColor(small, rgb, cv.COLOR_RGBA2RGB);
        const hsv = keep(new cv.Mat());
        cv.cvtColor(rgb, hsv, cv.COLOR_RGB2HSV);
        const gray = keep(new cv.Mat());
        cv.cvtColor(small, gray, cv.COLOR_RGBA2GRAY);
        const kernel = (size) => keep(cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(size, size)));
        const longSide = Math.max(small.cols, small.rows);

        const low = keep(new cv.Mat(hsv.rows, hsv.cols, hsv.type(), [0, 80, 60, 0]));
        const high = keep(new cv.Mat(hsv.rows, hsv.cols, hsv.type(), [180, 255, 255, 0]));
        const colour = keep(new cv.Mat());
        cv.inRange(hsv, low, high, colour);

        const outlines = (mask) => {
            const contours = keep(new cv.MatVector());
            cv.findContours(mask, contours, keep(new cv.Mat()), cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
            return Array.from({ length: contours.size() }, (_, i) => keep(contours.get(i)));
        };

        // Stamps: large, compact blobs of coloured ink.
        const blobs = keep(new cv.Mat());
        cv.morphologyEx(colour, blobs, cv.MORPH_CLOSE, kernel(15));
        const stamps = outlines(blobs).map((c) => cv.boundingRect(c)).filter((r) => {
            const aspect = r.width / r.height;
            return Math.min(r.width, r.height) > longSide * 0.07 && aspect > 0.6 && aspect < 1.7;
        });

        // Signatures: wide, tall, thin strokes in what is left once stamps and ruled lines are removed.
        const ink = keep(new cv.Mat());
        cv.adaptiveThreshold(gray, ink, 255, cv.ADAPTIVE_THRESH_MEAN_C, cv.THRESH_BINARY_INV, 31, 15);
        stamps.forEach((r) => cv.rectangle(ink, new cv.Point(r.x - 4, r.y - 4), new cv.Point(r.x + r.width + 4, r.y + r.height + 4), new cv.Scalar(0), -1));
        const ruled = keep(new cv.Mat());
        cv.morphologyEx(ink, ruled, cv.MORPH_OPEN, keep(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(Math.round(longSide / 12), 1))));
        cv.dilate(ruled, ruled, kernel(3));
        cv.subtract(ink, ruled, ink);
        const boxes = outlines(ink).map((c) => cv.boundingRect(c)).filter((r) => r.height > 4);
        const heights = boxes.map((r) => r.height).sort((a, b) => a - b);
        const letter = Math.max(8, heights[heights.length >> 1] || 8);
        cv.morphologyEx(ink, ink, cv.MORPH_CLOSE, kernel(9));
        const signatures = outlines(ink).filter((c) => {
            const r = cv.boundingRect(c);
            const filled = cv.countNonZero(keep(ink.roi(r))) / (r.width * r.height);
            return r.height > letter * 2.2 && r.width > letter * 4 && r.width > r.height * 1.2 && filled < 0.4;
        }).map((c) => cv.boundingRect(c));

        const toFull = (r) => ({ x: r.x / scale, y: r.y / scale, width: r.width / scale, height: r.height / scale });
        const found = { stamps: stamps.map(toFull), signatures: signatures.map(toFull) };
        const marked = copyCanvas(image);
        const g = marked.getContext('2d');
        found.stamps.forEach((r) => drawBox(g, r, 'stamp?', '#e5004c'));
        found.signatures.forEach((r) => drawBox(g, r, 'signature?', '#0a7cff'));
        const plural = (n, word) => `${n} possible ${word} area${n === 1 ? '' : 's'}`;
        return {
            summary: `${plural(stamps.length, 'stamp')} and ${plural(signatures.length, 'signature')}.`,
            details: ['Red boxes: compact coloured ink. Blue boxes: large handwriting-like strokes.'],
            views: [{ title: 'Marked areas', canvas: marked }],
            data: found
        };
    });
}

lab({ samples: [{ label: 'Sample: signed form', make: formSample }], run: findMarks });
