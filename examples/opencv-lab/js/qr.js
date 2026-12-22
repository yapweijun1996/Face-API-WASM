'use strict';

function qrSample() {
    const text = 'LAB-DEMO-0042 (sample)';
    const page = makeCanvas(800, 700, '#cfd6d2');
    const g = page.getContext('2d');
    g.translate(400, 340);
    g.rotate(0.14);
    g.fillStyle = '#fff';
    g.fillRect(-210, -210, 420, 470);
    g.fillStyle = '#111';
    qrModules(text).forEach((row, y) => row.forEach((dark, x) => {
        if (dark) g.fillRect(x * 13 - 162, y * 13 - 162, 13.5, 13.5);
    }));
    g.font = '24px sans-serif';
    g.textAlign = 'center';
    g.fillText('Made-up test ticket', 0, 228);
    return { images: [page], truth: { text, centre: { x: 400, y: 340 } } };
}

function readQr([image]) {
    const marked = copyCanvas(image);
    if (typeof cv.QRCodeDetector !== 'function') {
        return { summary: 'This OpenCV.js build has no QR detector.', views: [{ title: 'Image', canvas: marked }], data: { found: false, text: '' } };
    }
    return withMats((keep) => {
        const detector = keep(new cv.QRCodeDetector());
        const source = keep(cv.imread(image));
        const gray = keep(new cv.Mat());
        cv.cvtColor(source, gray, cv.COLOR_RGBA2GRAY);
        let text = '';
        let corners = null;
        // The detector sometimes misses a good code at one size, so try several, plain and black-and-white.
        let attempts = 0;
        for (const scale of [1, 0.8, 0.6, 0.5, 0.35]) {
            const sized = keep(new cv.Mat());
            cv.resize(gray, sized, new cv.Size(Math.round(gray.cols * scale), Math.round(gray.rows * scale)), 0, 0, cv.INTER_AREA);
            const binary = keep(new cv.Mat());
            cv.threshold(sized, binary, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
            for (const candidate of [sized, binary]) {
                attempts++;
                const points = keep(new cv.Mat());
                text = detector.detectAndDecode(candidate, points);
                if (points.rows * points.cols >= 4) {
                    corners = [0, 1, 2, 3].map((i) => ({ x: points.data32F[i * 2] / scale, y: points.data32F[i * 2 + 1] / scale }));
                }
                if (text) break;
            }
            if (text) break;
        }
        if (corners) {
            const g = marked.getContext('2d');
            g.strokeStyle = '#e5004c';
            g.lineWidth = Math.max(3, marked.width / 200);
            g.beginPath();
            corners.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
            g.closePath();
            g.stroke();
        }
        let summary = 'No QR code found.';
        if (text) summary = `QR text: ${text}`;
        else if (corners) summary = 'A QR code was located but could not be decoded. Try a sharper, closer photo.';
        return {
            summary,
            details: [`Detector: cv.QRCodeDetector from this OpenCV.js 4.14.0 build. Attempts used: ${attempts} of 10.`],
            views: [{ title: corners ? 'Located code' : 'Image', canvas: marked }],
            data: { found: !!corners, text, corners }
        };
    });
}

lab({ samples: [{ label: 'Sample: QR ticket', make: qrSample }], run: readQr });
