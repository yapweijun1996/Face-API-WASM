'use strict';

function subjectSample() {
    const canvas = makeCanvas(480, 360, '#7fa7c9');
    const g = canvas.getContext('2d');
    const random = seeded(5);
    for (let i = 0; i < 500; i++) { g.fillStyle = random() < 0.5 ? '#8fb4d2' : '#6c96bb'; g.fillRect(random() * 480, random() * 360, 8, 8); }
    g.fillStyle = '#c8452d';
    g.beginPath(); g.ellipse(240, 190, 90, 120, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#e8b23c';
    g.beginPath(); g.arc(240, 150, 40, 0, Math.PI * 2); g.fill();
    const area = Math.round(Math.PI * 90 * 120);
    return { images: [canvas], truth: { area, box: { x: 130, y: 50, width: 220, height: 280 } } };
}

/** Discs that overlap slightly, so plain counting would merge them. */
function touchingSample() {
    const canvas = makeCanvas(520, 380, '#111');
    const g = canvas.getContext('2d');
    g.fillStyle = '#ddd';
    const discs = [[100, 110], [190, 110], [145, 190], [350, 120], [350, 212], [250, 300], [420, 290]];
    discs.forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 48, 0, Math.PI * 2); g.fill(); });
    return { images: [canvas], truth: { count: discs.length } };
}

function damagedSample() {
    const clean = sceneSample(480, 360);
    const damaged = copyCanvas(clean);
    const g = damaged.getContext('2d');
    const strokes = [[[40, 80], [200, 130], [300, 90]], [[100, 300], [380, 220]]];
    g.strokeStyle = '#fff';
    g.lineWidth = 9;
    g.lineCap = 'round';
    strokes.forEach((s) => { g.beginPath(); s.forEach(([x, y]) => g.lineTo(x, y)); g.stroke(); });
    return { images: [damaged], truth: { clean, strokes } };
}

function difference(a, b) {
    const x = a.getContext('2d').getImageData(0, 0, a.width, a.height).data;
    const y = b.getContext('2d').getImageData(0, 0, b.width, b.height).data;
    let sum = 0;
    for (let i = 0; i < x.length; i += 4) for (let c = 0; c < 3; c++) sum += Math.abs(x[i + c] - y[i + c]);
    return +(sum / (x.length * 0.75)).toFixed(2);
}

function segment([image], p, memory, rerun) {
    return withMats((keep) => {
        const rgb = readRgb(keep, image);
        const truth = window.labState.truth;
        if (p.demo === 'grabcut') {
            const box = memory.box || (truth && truth.box) || { x: image.width * 0.1, y: image.height * 0.1, width: image.width * 0.8, height: image.height * 0.8 };
            const scale = Math.min(1, 500 / Math.max(rgb.cols, rgb.rows));
            const small = keep(new cv.Mat());
            cv.resize(rgb, small, new cv.Size(Math.round(rgb.cols * scale), Math.round(rgb.rows * scale)), 0, 0, cv.INTER_AREA);
            const mask = keep(new cv.Mat());
            const rect = new cv.Rect(Math.max(0, Math.round(box.x * scale)), Math.max(0, Math.round(box.y * scale)), Math.round(box.width * scale), Math.round(box.height * scale));
            rect.width = Math.min(rect.width, small.cols - rect.x);
            rect.height = Math.min(rect.height, small.rows - rect.y);
            cv.grabCut(small, mask, rect, keep(new cv.Mat()), keep(new cv.Mat()), 5, cv.GC_INIT_WITH_RECT);
            const cut = keep(small.clone());
            let kept = 0;
            for (let i = 0; i < mask.data.length; i++) {
                if (mask.data[i] === cv.GC_FGD || mask.data[i] === cv.GC_PR_FGD) kept++;
                else cut.data.fill(255, i * 3, i * 3 + 3);
            }
            const marked = copyCanvas(image);
            drawBox(marked.getContext('2d'), box);
            const area = Math.round(kept / (scale * scale));
            return {
                summary: `Foreground covers ${((100 * kept) / mask.data.length).toFixed(1)}% of the image.`,
                details: ['Drag a box around the subject on the first view to run it again.'],
                views: [view('Drag a box here', marked, { onBox: (r) => { memory.box = r; rerun(); } }), view('Cut out', cut)],
                data: { area }
            };
        }
        if (p.demo === 'watershed') {
            const gray = readGray(keep, image);
            const mask = keep(new cv.Mat());
            cv.threshold(gray, mask, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
            const edge = [mask.row(0), mask.col(0), mask.row(mask.rows - 1), mask.col(mask.cols - 1)].map(keep);
            if (edge.reduce((s, m) => s + cv.mean(m)[0], 0) / 4 > 127) cv.bitwise_not(mask, mask);
            const kernel = keep(cv.Mat.ones(3, 3, cv.CV_8U));
            cv.morphologyEx(mask, mask, cv.MORPH_OPEN, kernel);
            const background = keep(new cv.Mat());
            cv.dilate(mask, background, kernel, new cv.Point(-1, -1), 3);
            // Object centres are the points far from any edge.
            const distance = keep(new cv.Mat());
            cv.distanceTransform(mask, distance, cv.DIST_L2, 5);
            const peaks = keep(new cv.Mat());
            cv.threshold(distance, peaks, (p.core / 100) * cv.minMaxLoc(distance).maxVal, 255, cv.THRESH_BINARY);
            peaks.convertTo(peaks, cv.CV_8U);
            const unknown = keep(new cv.Mat());
            cv.subtract(background, peaks, unknown);
            const markers = keep(new cv.Mat());
            const labels = cv.connectedComponents(peaks, markers, 8, cv.CV_32S);
            for (let i = 0; i < markers.data32S.length; i++) markers.data32S[i] = unknown.data[i] ? 0 : markers.data32S[i] + 1;
            cv.watershed(rgb, markers);
            const out = keep(rgb.clone());
            for (let i = 0; i < markers.data32S.length; i++) {
                const id = markers.data32S[i];
                if (id > 1) [(id * 67) % 200 + 40, (id * 149) % 200 + 40, (id * 211) % 200 + 40].forEach((v, c) => { out.data[i * 3 + c] = v; });
                if (id === -1) out.data.set([229, 0, 76], i * 3);
            }
            return { summary: `${labels - 1} object${labels === 2 ? '' : 's'} separated.`, details: ['Lower "core size" joins pieces; higher splits touching objects but can drop small ones.'], views: [view('Input', copyCanvas(image)), view('Watershed regions', out)], data: { count: labels - 1 } };
        }

        const mask = keep(new cv.Mat.zeros(rgb.rows, rgb.cols, cv.CV_8U));
        if (truth && !memory.paint) memory.paint = truth.strokes.map((s) => ({ points: s.map(([x, y]) => ({ x, y })), width: 13 }));
        memory.paint = memory.paint || [];
        memory.paint.forEach(({ points, width }) => {
            points.forEach((a, i) => {
                const b = points[i + 1] || a;
                cv.line(mask, new cv.Point(a.x, a.y), new cv.Point(b.x, b.y), new cv.Scalar(255), Math.round(width));
            });
        });
        const out = keep(new cv.Mat());
        cv.inpaint(rgb, mask, out, p.radius, p.method === 'ns' ? cv.INPAINT_NS : cv.INPAINT_TELEA);
        const repaired = matToCanvas(out);
        const marked = copyCanvas(image);
        const scores = truth ? { before: difference(image, truth.clean), after: difference(repaired, truth.clean) } : null;
        return {
            summary: memory.paint.length ? 'Painted areas were filled in from their surroundings.' : 'Paint over a scratch or unwanted mark on the first view.',
            details: scores ? [`Average pixel error against the undamaged sample: ${scores.before} before, ${scores.after} after.`] : ['Each stroke you paint is added to the area to repair.'],
            views: [view('Paint here', marked, { onPaint: (points, width) => { memory.paint.push({ points, width }); rerun(); } }), view('Repaired', repaired), view('Repair area', mask)],
            data: { scores }
        };
    });
}

lab({
    controls: [
        { id: 'demo', label: 'Demo', options: [['grabcut', 'GrabCut: cut out a subject'], ['watershed', 'Watershed: split touching objects'], ['inpaint', 'Inpaint: repair damage']] },
        { id: 'core', label: 'Core size %', min: 20, max: 90, value: 60, show: ['watershed'] },
        { id: 'method', label: 'Method', options: [['telea', 'Telea'], ['ns', 'Navier-Stokes']], show: ['inpaint'] },
        { id: 'radius', label: 'Repair radius', min: 1, max: 15, value: 4, show: ['inpaint'] }
    ],
    samples: [
        { label: 'Sample: subject', show: ['grabcut'], make: subjectSample },
        { label: 'Sample: touching discs', show: ['watershed'], make: touchingSample },
        { label: 'Sample: scratched scene', show: ['inpaint'], make: damagedSample }
    ],
    run: segment
});
