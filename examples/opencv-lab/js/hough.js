'use strict';

function linesSample() {
    const canvas = makeCanvas(600, 420, '#fff');
    const g = canvas.getContext('2d');
    g.strokeStyle = '#222';
    g.lineWidth = 3;
    const lines = [[40, 60, 560, 60], [80, 100, 80, 390], [140, 380, 540, 140], [160, 130, 420, 330]];
    lines.forEach(([a, b, c, d]) => { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); });
    return { images: [canvas], truth: { lines } };
}

function circlesSample() {
    const canvas = makeCanvas(600, 420, '#eee');
    const g = canvas.getContext('2d');
    const circles = [[120, 120, 60], [330, 110, 45], [480, 200, 80], [200, 300, 70], [360, 320, 35]];
    g.fillStyle = '#345';
    circles.forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); });
    return { images: [canvas], truth: { circles } };
}

function hough([image], p) {
    return withMats((keep) => {
        const gray = readGray(keep, image);
        const marked = copyCanvas(image);
        const g = marked.getContext('2d');
        g.strokeStyle = '#e5004c';
        g.lineWidth = Math.max(2, image.width / 250);
        const found = keep(new cv.Mat());
        if (p.demo === 'lines') {
            const edges = keep(new cv.Mat());
            cv.Canny(gray, edges, 50, 150);
            cv.HoughLinesP(edges, found, 1, Math.PI / 180, p.votes, p.length, p.gap);
            const lines = Array.from({ length: found.rows }, (_, i) => [0, 1, 2, 3].map((k) => found.data32S[i * 4 + k]));
            lines.forEach(([a, b, c, d]) => { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); });
            return { summary: `${lines.length} line segment${lines.length === 1 ? '' : 's'} found.`, details: ['A thick line has two edges, so one drawn line usually gives two segments.'], views: [view('Lines found', marked), view('Edges used', edges)], data: { lines } };
        }
        cv.medianBlur(gray, gray, 5);
        cv.HoughCircles(gray, found, cv.HOUGH_GRADIENT, 1, p.apart, 100, p.accumulator, p.minR, p.maxR);
        const circles = Array.from({ length: found.cols }, (_, i) => [0, 1, 2].map((k) => Math.round(found.data32F[i * 3 + k])));
        circles.forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke(); g.strokeRect(x - 1, y - 1, 2, 2); });
        return { summary: `${circles.length} circle${circles.length === 1 ? '' : 's'} found.`, details: circles.slice(0, 20).map(([x, y, r], i) => `${i + 1}: centre (${x}, ${y}), radius ${r}`), views: [view('Circles found', marked)], data: { circles } };
    });
}

lab({
    controls: [
        { id: 'demo', label: 'Demo', options: [['lines', 'Lines'], ['circles', 'Circles']] },
        { id: 'votes', label: 'Votes needed', min: 10, max: 200, value: 60, show: ['lines'] },
        { id: 'length', label: 'Shortest line px', min: 10, max: 300, value: 60, show: ['lines'] },
        { id: 'gap', label: 'Join gaps up to px', min: 0, max: 50, value: 8, show: ['lines'] },
        { id: 'apart', label: 'Min distance between centres', min: 10, max: 200, value: 60, show: ['circles'] },
        { id: 'accumulator', label: 'Strictness', min: 10, max: 60, value: 22, show: ['circles'] },
        { id: 'minR', label: 'Min radius', min: 5, max: 100, value: 20, show: ['circles'] },
        { id: 'maxR', label: 'Max radius', min: 20, max: 300, value: 120, show: ['circles'] }
    ],
    samples: [
        { label: 'Sample: four lines', show: ['lines'], make: linesSample },
        { label: 'Sample: five circles', show: ['circles'], make: circlesSample }
    ],
    run: hough
});
