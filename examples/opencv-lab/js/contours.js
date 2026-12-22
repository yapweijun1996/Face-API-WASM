'use strict';

function analyse([image], p) {
    return withMats((keep) => {
        const gray = readGray(keep, image);
        const out = keep(new cv.Mat());
        if (p.demo === 'canny') {
            cv.Canny(gray, out, p.low, p.high);
            const share = cv.countNonZero(out) / (out.rows * out.cols);
            return { summary: `Canny marked ${(share * 100).toFixed(2)}% of pixels as edges.`, views: [photoView('Input', image), view('Canny edges', out)], data: { share } };
        }
        if (p.demo === 'sobel') {
            const gradient = (dx, dy) => {
                const raw = keep(new cv.Mat());
                const abs = keep(new cv.Mat());
                cv.Sobel(gray, raw, cv.CV_16S, dx, dy, p.ksize);
                cv.convertScaleAbs(raw, abs, 1, 0);
                return abs;
            };
            const x = gradient(1, 0);
            const y = gradient(0, 1);
            cv.addWeighted(x, 0.5, y, 0.5, 0, out);
            return { summary: 'Sobel measures how fast brightness changes in each direction.', views: [view('X: upright edges', x), view('Y: level edges', y), view('Combined', out)], data: { mean: cv.mean(out)[0] } };
        }

        const mask = keep(new cv.Mat());
        cv.threshold(gray, mask, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
        // Objects must be white: if most of the border is white, invert.
        const border = [mask.row(0), mask.row(mask.rows - 1), mask.col(0), mask.col(mask.cols - 1)].map(keep);
        if (border.reduce((sum, m) => sum + cv.mean(m)[0], 0) / 4 > 127) cv.bitwise_not(mask, mask);
        const marked = copyCanvas(image);
        const g = marked.getContext('2d');

        if (p.demo === 'contours') {
            const contours = keep(new cv.MatVector());
            cv.findContours(mask, contours, keep(new cv.Mat()), cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
            const shapes = [];
            for (let i = 0; i < contours.size(); i++) {
                const contour = keep(contours.get(i));
                const area = cv.contourArea(contour);
                if (area < 100) continue;
                const perimeter = cv.arcLength(contour, true);
                const polygon = keep(new cv.Mat());
                cv.approxPolyDP(contour, polygon, (p.epsilon / 100) * perimeter, true);
                shapes.push({ area: Math.round(area), perimeter: Math.round(perimeter), corners: polygon.rows, box: cv.boundingRect(contour), points: Array.from({ length: polygon.rows }, (_, k) => [polygon.data32S[k * 2], polygon.data32S[k * 2 + 1]]) });
            }
            shapes.sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x);
            shapes.forEach((s, i) => {
                drawBox(g, s.box, String(i + 1), '#0a7cff');
                g.strokeStyle = '#00d084';
                g.lineWidth = 3;
                g.beginPath();
                s.points.forEach(([x, y]) => g.lineTo(x, y));
                g.closePath();
                g.stroke();
            });
            return {
                summary: `${shapes.length} outline${shapes.length === 1 ? '' : 's'} found.`,
                details: shapes.slice(0, 20).map((s, i) => `${i + 1}: area ${s.area}, perimeter ${s.perimeter}, box ${s.box.width} x ${s.box.height}, ${s.corners} polygon corners`),
                views: [view('Boxes and polygons', marked), view('Mask', mask)],
                data: { shapes }
            };
        }
        if (p.demo === 'components') {
            const labels = keep(new cv.Mat());
            const stats = keep(new cv.Mat());
            const count = cv.connectedComponentsWithStats(mask, labels, stats, keep(new cv.Mat()), 8, cv.CV_32S);
            const colour = keep(new cv.Mat(mask.rows, mask.cols, cv.CV_8UC3, [0, 0, 0, 0]));
            const ids = labels.data32S;
            for (let i = 0; i < ids.length; i++) {
                if (!ids[i]) continue;
                colour.data[i * 3] = (ids[i] * 67) % 200 + 55;
                colour.data[i * 3 + 1] = (ids[i] * 149) % 200 + 55;
                colour.data[i * 3 + 2] = (ids[i] * 211) % 200 + 55;
            }
            const areas = Array.from({ length: count - 1 }, (_, i) => stats.intAt(i + 1, cv.CC_STAT_AREA));
            return { summary: `${count - 1} connected region${count === 2 ? '' : 's'}.`, details: [`Pixel areas: ${areas.slice(0, 20).join(', ')}${areas.length > 20 ? ', ...' : ''}`], views: [view('Mask', mask), view('Each region coloured', colour)], data: { count: count - 1, areas } };
        }
        cv.distanceTransform(mask, out, cv.DIST_L2, 5);
        const { maxVal, maxLoc } = cv.minMaxLoc(out);
        const shown = keep(new cv.Mat());
        cv.normalize(out, shown, 0, 255, cv.NORM_MINMAX, cv.CV_8U);
        g.strokeStyle = '#e5004c';
        g.lineWidth = 3;
        g.beginPath();
        g.arc(maxLoc.x, maxLoc.y, maxVal, 0, Math.PI * 2);
        g.stroke();
        return { summary: `The point farthest from any background is ${maxVal.toFixed(1)} px inside a shape.`, details: ['The red circle is the largest circle that fits inside an object.'], views: [view('Largest inner circle', marked), view('Distance map', shown)], data: { max: maxVal } };
    });
}

lab({
    controls: [
        { id: 'demo', label: 'Demo', options: [['contours', 'Contours, area, box, polygon'], ['canny', 'Canny edges'], ['sobel', 'Sobel gradients'], ['components', 'Connected components'], ['distance', 'Distance transform']] },
        { id: 'epsilon', label: 'Polygon tolerance %', min: 0.5, max: 8, step: 0.5, value: 2, show: ['contours'] },
        { id: 'low', label: 'Low threshold', min: 0, max: 255, value: 50, show: ['canny'] },
        { id: 'high', label: 'High threshold', min: 0, max: 255, value: 150, show: ['canny'] },
        { id: 'ksize', label: 'Kernel size', min: 3, max: 7, step: 2, value: 3, show: ['sobel'] }
    ],
    samples: [{ label: 'Sample: five shapes', make: () => ({ images: [shapesPage()], truth: SHAPES }) }],
    run: analyse
});
