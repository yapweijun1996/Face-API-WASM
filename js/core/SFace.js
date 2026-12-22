/**
 * SFace.js
 * --------
 * SFace face recognition (OpenCV Zoo, Apache 2.0) on onnxruntime-web.
 * face-api still finds the face and its 68 landmarks; SFace replaces only the
 * recognition step. The runtime and model are downloaded on first use.
 */
(function (root) {
    'use strict';

    const SIZE = 112;
    /** Where eyes, nose and mouth corners must land in the 112x112 input. */
    const TEMPLATE = [[38.2946, 51.6963], [73.5318, 51.5014], [56.0252, 71.7366], [41.5493, 92.3655], [70.7299, 92.2041]];

    /** Five alignment points from face-api's 68 landmarks. */
    function fivePoints(landmarks) {
        const mean = (from, to) => {
            const part = landmarks.slice(from, to);
            return [part.reduce((s, p) => s + p.x, 0) / part.length, part.reduce((s, p) => s + p.y, 0) / part.length];
        };
        const at = (i) => [landmarks[i].x, landmarks[i].y];
        return [mean(36, 42), mean(42, 48), at(30), at(48), at(54)];
    }

    /**
     * Least-squares rotation + uniform scale + shift mapping `from` onto `to`,
     * as canvas setTransform arguments [a, b, c, d, e, f].
     */
    function similarity(from, to) {
        const centre = (pts) => [0, 1].map((i) => pts.reduce((s, p) => s + p[i], 0) / pts.length);
        const [fx, fy] = centre(from);
        const [tx, ty] = centre(to);
        let dot = 0;
        let cross = 0;
        let norm = 0;
        from.forEach(([x, y], i) => {
            const px = x - fx;
            const py = y - fy;
            const qx = to[i][0] - tx;
            const qy = to[i][1] - ty;
            dot += px * qx + py * qy;
            cross += px * qy - py * qx;
            norm += px * px + py * py;
        });
        const a = dot / norm;
        const b = cross / norm;
        return [a, b, -b, a, tx - (a * fx - b * fy), ty - (b * fx + a * fy)];
    }

    /** Cut the aligned 112x112 face out of `source`. */
    function alignedCrop(source, landmarks) {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = SIZE;
        const context = canvas.getContext('2d');
        context.setTransform(...similarity(fivePoints(landmarks), TEMPLATE));
        context.drawImage(source, 0, 0);
        return canvas;
    }

    let session = null;

    function loadScript(src) {
        return new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = src;
            const fail = () => {
                script.remove();
                reject(new Error(`Could not load ${src}`));
            };
            const timer = setTimeout(fail, root.Download.idleMs);
            script.onload = () => {
                clearTimeout(timer);
                resolve();
            };
            script.onerror = () => {
                clearTimeout(timer);
                fail();
            };
            document.head.appendChild(script);
        });
    }

    /** onProgress(percent) follows the two large files; the first call starts the download. */
    function load(onProgress = () => {}) {
        session = session || (async () => {
            if (!root.ort) await loadScript('./js/lib/ort/ort.wasm.min.js');
            root.ort.env.wasm.wasmPaths = new URL('./js/lib/ort/', document.baseURI).href;
            // Threads need COOP/COEP headers, which GitHub Pages cannot send.
            root.ort.env.wasm.numThreads = 1;
            const files = ['models/sface/face_recognition_sface_int8.onnx', 'js/lib/ort/ort-wasm-simd-threaded.wasm'];
            const total = root.Download.sizeOf(files);
            let received = 0;
            const [model, wasm] = await Promise.all(files.map(async (file) => root.Download.get(`./${file}`, (bytes) => {
                received += bytes;
                onProgress(root.Download.percent(received, total));
            })));
            root.ort.env.wasm.wasmBinary = wasm;
            return root.ort.InferenceSession.create(model, { logSeverityLevel: 3 });
        })().catch((error) => {
            session = null;
            throw error;
        });
        return session;
    }

    /** Unit-length 128-d embedding of an aligned crop. */
    async function embed(crop) {
        const model = await load();
        const { data } = crop.getContext('2d').getImageData(0, 0, SIZE, SIZE);
        // The model takes RGB, 0..255, channels first; normalisation is inside the graph.
        const input = new Float32Array(3 * SIZE * SIZE);
        for (let i = 0; i < SIZE * SIZE; i++) {
            for (let c = 0; c < 3; c++) input[c * SIZE * SIZE + i] = data[i * 4 + c];
        }
        const output = await model.run({ [model.inputNames[0]]: new root.ort.Tensor('float32', input, [1, 3, SIZE, SIZE]) });
        const vector = Float32Array.from(output[model.outputNames[0]].data);
        const length = Math.hypot(...vector) || 1;
        return vector.map((v) => v / length);
    }

    const api = { load, embed, alignedCrop, fivePoints, similarity, TEMPLATE };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.SFace = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
