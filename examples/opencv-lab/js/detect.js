'use strict';

/** A shaded cartoon face. Detectors are trained on real photos, so this is only a rough test. */
function drawFace(g, cx, cy, s) {
    const soft = (x, y, rx, ry, color, blur) => {
        g.filter = `blur(${blur * s}px)`;
        g.fillStyle = color;
        g.beginPath();
        g.ellipse(cx + x * s, cy + y * s, rx * s, ry * s, 0, 0, Math.PI * 2);
        g.fill();
    };
    soft(0, -18, 92, 112, '#3a2a20', 2);
    soft(0, 8, 78, 100, '#d9a887', 2);
    soft(0, -38, 60, 30, '#ecc3a3', 12);
    [-32, 32].forEach((x) => {
        soft(x, -8, 24, 15, '#a9785c', 6);
        soft(x, -26, 24, 5, '#4a3020', 2);
        soft(x, -6, 15, 8, '#f4ede8', 1);
        soft(x, -6, 7, 7, '#2a1a12', 0.5);
    });
    soft(0, 12, 9, 32, '#eec5a5', 5);
    soft(0, 35, 18, 8, '#a97158', 4);
    soft(0, 62, 30, 9, '#8e4a45', 2);
    soft(0, 62, 26, 2, '#4d2522', 1);
    g.filter = 'none';
}

function faceSample() {
    const canvas = makeCanvas(640, 420, '#9aa8b0');
    const g = canvas.getContext('2d');
    drawFace(g, 180, 210, 1.1);
    drawFace(g, 470, 200, 0.85);
    return { images: [canvas], truth: { faces: [{ x: 94, y: 100, width: 172, height: 220 }, { x: 404, y: 115, width: 132, height: 170 }] } };
}

function peopleSample() {
    const canvas = makeCanvas(640, 420, '#c9ced1');
    const g = canvas.getContext('2d');
    g.fillStyle = '#8a8f86';
    g.fillRect(0, 330, 640, 90);
    const person = (x, top, s) => {
        g.save();
        g.translate(x, top);
        g.scale(s, s);
        g.strokeStyle = g.fillStyle = '#23272e';
        g.lineCap = 'round';
        g.beginPath(); g.arc(0, 22, 19, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.moveTo(-26, 52); g.quadraticCurveTo(0, 40, 26, 52); g.lineTo(18, 130); g.lineTo(-18, 130); g.closePath(); g.fill();
        g.lineWidth = 13; g.beginPath(); g.moveTo(-24, 56); g.lineTo(-37, 135); g.moveTo(24, 56); g.lineTo(37, 135); g.stroke();
        g.lineWidth = 18; g.beginPath(); g.moveTo(-10, 128); g.lineTo(-22, 228); g.moveTo(10, 128); g.lineTo(24, 228); g.stroke();
        g.restore();
    };
    person(190, 90, 1.15);
    person(450, 110, 1.05);
    return { images: [canvas], truth: { people: 2 } };
}

async function detect([image], p) {
    const files = [];
    if (p.demo === 'haar') files.push(await modelFile('./models/haar/haarcascade_frontalface_default.xml'), await modelFile('./models/haar/haarcascade_eye.xml'));
    if (p.demo === 'yunet') files.push(await modelFile('./models/yunet/yunet.onnx'));
    return withMats((keep) => {
        const scale = Math.min(1, 800 / Math.max(image.width, image.height));
        const rgba = keep(cv.imread(image));
        cv.resize(rgba, rgba, new cv.Size(Math.round(image.width * scale), Math.round(image.height * scale)), 0, 0, cv.INTER_AREA);
        const marked = copyCanvas(image);
        const g = marked.getContext('2d');
        const full = (r) => ({ x: r.x / scale, y: r.y / scale, width: r.width / scale, height: r.height / scale });
        const list = (vector) => Array.from({ length: vector.size() }, (_, i) => vector.get(i));
        const done = (summary, details, data) => ({ summary, details, views: [view('Result', marked)], data });
        const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

        if (p.demo === 'haar') {
            const gray = keep(new cv.Mat());
            cv.cvtColor(rgba, gray, cv.COLOR_RGBA2GRAY);
            const load = (name) => { const c = keep(new cv.CascadeClassifier()); if (!c.load(name)) throw new Error(`could not load ${name}`); return c; };
            const faceFinder = load(files[0]);
            const eyeFinder = load(files[1]);
            const faces = keep(new cv.RectVector());
            faceFinder.detectMultiScale(gray, faces, 1.1, p.neighbours, 0, new cv.Size(40, 40), new cv.Size(0, 0));
            let eyes = 0;
            const boxes = list(faces).map((face) => {
                drawBox(g, full(face), 'face');
                // Look for eyes in the upper part of each face only.
                const upper = keep(gray.roi(new cv.Rect(face.x, face.y, face.width, Math.round(face.height * 0.65))));
                const found = keep(new cv.RectVector());
                eyeFinder.detectMultiScale(upper, found, 1.1, 3, 0, new cv.Size(10, 10), new cv.Size(0, 0));
                list(found).forEach((e) => { eyes++; drawBox(g, full({ x: face.x + e.x, y: face.y + e.y, width: e.width, height: e.height }), undefined, '#0a7cff'); });
                return full(face);
            });
            return done(`${plural(boxes.length, 'face', 'faces')} and ${plural(eyes, 'eye', 'eyes')} found.`, ['Haar cascades: fast and old. Works best on upright, front-facing, well-lit faces.'], { faces: boxes, eyes });
        }
        if (p.demo === 'hog') {
            // Below its 64 x 128 window HOG reads outside memory and can break every detector until reload.
            if (rgba.cols < 64 || rgba.rows < 128) return done('This image is too small or too flat for the people detector.', ['It needs at least 64 x 128 pixels after the longer side is reduced to 800.'], { people: [] });
            const rgb = keep(new cv.Mat());
            cv.cvtColor(rgba, rgb, cv.COLOR_RGBA2RGB);
            const hog = keep(new cv.HOGDescriptor());
            // The built-in weights come as a vector, but setSVMDetector only accepts a Mat.
            const vector = keep(cv.HOGDescriptor.getDefaultPeopleDetector());
            const values = Array.from({ length: vector.size() }, (_, i) => vector.get(i));
            hog.setSVMDetector(keep(cv.matFromArray(values.length, 1, cv.CV_32F, values)));
            const found = keep(new cv.RectVector());
            const weights = keep(new cv.DoubleVector());
            hog.detectMultiScale(rgb, found, weights, 0, new cv.Size(8, 8), new cv.Size(16, 16), 1.05, 2, false);
            const people = list(found).map(full).filter((_, i) => weights.get(i) >= p.score / 100);
            people.forEach((r) => drawBox(g, r, 'person'));
            return done(`${plural(people.length, 'person', 'people')} found.`, ['HOG people detector: needs standing, mostly whole bodies at least about 128 px tall. It misses and invents people fairly often.'], { people });
        }
        const bgr = keep(new cv.Mat());
        cv.cvtColor(rgba, bgr, cv.COLOR_RGBA2BGR);
        const net = keep(new cv.FaceDetectorYN(files[0], '', new cv.Size(bgr.cols, bgr.rows), p.confidence / 100, 0.3, 5000));
        const out = keep(new cv.Mat());
        net.detect(bgr, out);
        const faces = [];
        for (let i = 0; i < out.rows; i++) {
            const v = Array.from({ length: 15 }, (_, k) => out.floatAt(i, k));
            const box = full({ x: v[0], y: v[1], width: v[2], height: v[3] });
            faces.push({ ...box, score: v[14] });
            drawBox(g, box, `${Math.round(v[14] * 100)}%`);
            g.fillStyle = '#00d084';
            for (let k = 4; k < 14; k += 2) g.fillRect(v[k] / scale - 3, v[k + 1] / scale - 3, 6, 6);
        }
        return done(`${plural(faces.length, 'face', 'faces')} found by the YuNet neural network.`, ['Model: yunet.onnx (ONNX, 233 KB, MIT) run by OpenCV.js DNN through FaceDetectorYN.'], { faces });
    });
}

lab({
    controls: [
        { id: 'demo', label: 'Detector', options: [['yunet', 'YuNet face (ONNX neural network)'], ['haar', 'Haar face and eyes'], ['hog', 'HOG people']] },
        { id: 'confidence', label: 'Min confidence %', min: 30, max: 95, value: 60, show: ['yunet'] },
        { id: 'neighbours', label: 'Strictness', min: 1, max: 10, value: 4, show: ['haar'] },
        { id: 'score', label: 'Min score %', min: 0, max: 150, value: 30, show: ['hog'] }
    ],
    samples: [
        { label: 'Sample: drawn faces', show: ['yunet', 'haar'], make: faceSample },
        { label: 'Sample: drawn walkers', show: ['hog'], make: peopleSample }
    ],
    run: detect
});
