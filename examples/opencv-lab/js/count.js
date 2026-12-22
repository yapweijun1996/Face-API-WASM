'use strict';

/** 8 to 23 separate shapes, at most one per grid cell so they never touch. */
function shapesSample() {
    const page = makeCanvas(900, 700, '#f3f1ea');
    const g = page.getContext('2d');
    const free = Array.from({ length: 30 }, (_, i) => i);
    const total = 8 + Math.floor(Math.random() * 16);
    const centres = [];
    for (let i = 0; i < total; i++) {
        const cell = free.splice(Math.floor(Math.random() * free.length), 1)[0];
        const x = (cell % 6) * 150 + 75 + (Math.random() - 0.5) * 30;
        const y = Math.floor(cell / 6) * 140 + 70 + (Math.random() - 0.5) * 24;
        const r = 26 + Math.random() * 24;
        g.fillStyle = ['#1f4e79', '#a83232', '#2e6b3a', '#333', '#8a5a00'][i % 5];
        g.beginPath();
        if (i % 3 === 2) g.rect(x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6);
        else g.ellipse(x, y, r, i % 3 ? r * 0.65 : r, i % 3 ? Math.random() * 3 : 0, 0, Math.PI * 2);
        g.fill();
        centres.push({ x, y });
    }
    return { images: [page], truth: { count: total, centres } };
}

function countObjects([image]) {
    return withMats((keep) => {
        const source = keep(cv.imread(image));
        const rgb = keep(new cv.Mat());
        cv.cvtColor(source, rgb, cv.COLOR_RGBA2RGB);
        cv.GaussianBlur(rgb, rgb, new cv.Size(5, 5), 0);

        // Background colour = median of the border pixels.
        const border = [[], [], []];
        const add = (x, y) => rgb.ucharPtr(y, x).forEach((v, c) => border[c].push(v));
        for (let x = 0; x < rgb.cols; x += 4) { add(x, 0); add(x, rgb.rows - 1); }
        for (let y = 0; y < rgb.rows; y += 4) { add(0, y); add(rgb.cols - 1, y); }
        const colour = border.map((v) => v.sort((a, b) => a - b)[v.length >> 1]);

        // Distance from the background in the most different channel.
        const background = keep(new cv.Mat(rgb.rows, rgb.cols, rgb.type(), [...colour, 0]));
        const diff = keep(new cv.Mat());
        cv.absdiff(rgb, background, diff);
        const channels = keep(new cv.MatVector());
        cv.split(diff, channels);
        const distance = keep(channels.get(0));
        for (let i = 1; i < 3; i++) cv.max(distance, keep(channels.get(i)), distance);
        const mask = keep(new cv.Mat());
        const level = cv.threshold(distance, mask, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
        if (level < 25) cv.threshold(distance, mask, 25, 255, cv.THRESH_BINARY);
        cv.morphologyEx(mask, mask, cv.MORPH_OPEN, keep(cv.Mat.ones(3, 3, cv.CV_8U)));

        const contours = keep(new cv.MatVector());
        cv.findContours(mask, contours, keep(new cv.Mat()), cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
        const objects = [];
        for (let i = 0; i < contours.size(); i++) {
            const contour = keep(contours.get(i));
            if (cv.contourArea(contour) < mask.rows * mask.cols * 0.0005) continue;
            const box = cv.boundingRect(contour);
            const m = cv.moments(contour);
            objects.push({ ...box, cx: m.m10 / m.m00, cy: m.m01 / m.m00 });
        }
        objects.sort((a, b) => a.cy - b.cy || a.cx - b.cx);
        const marked = copyCanvas(image);
        const g = marked.getContext('2d');
        objects.forEach((o, i) => drawBox(g, o, String(i + 1)));
        return {
            summary: `${objects.length} object${objects.length === 1 ? '' : 's'} counted.`,
            details: ['White in the mask is anything that differs from the background colour at the edges.'],
            views: [{ title: 'Counted', canvas: marked }, { title: 'Mask', canvas: matToCanvas(mask) }],
            data: { count: objects.length, objects }
        };
    });
}

lab({ samples: [{ label: 'Sample: random shapes', make: shapesSample }], run: countObjects });
