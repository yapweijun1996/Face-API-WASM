'use strict';

// L2 distance between normalised features. 1.03 is the app's "same person" line;
// 1.128 is the threshold OpenCV publishes for SFace.
const SAME = 1.03;
const MAYBE = 1.128;

// YuNet runs out of memory in this build on very large images.
const MAX_SIDE = 1024;
const CROP = 112; // SFace input size

function fit(image) {
    const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
    if (scale === 1) return image;
    const canvas = makeCanvas(Math.round(image.width * scale), Math.round(image.height * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
}

/** Largest face in the image, its aligned 112x112 crop and its normalised feature. */
function describeFace(keep, image, nets) {
    const rgba = keep(cv.imread(image));
    const rgb = keep(new cv.Mat());
    const bgr = keep(new cv.Mat());
    const found = keep(new cv.Mat());
    cv.cvtColor(rgba, rgb, cv.COLOR_RGBA2RGB);
    cv.cvtColor(rgba, bgr, cv.COLOR_RGBA2BGR);
    nets.yunet.setInputSize(new cv.Size(bgr.cols, bgr.rows));
    nets.yunet.detect(bgr, found);
    if (!found.rows) return null;

    // Each row: x, y, width, height, five points (x, y), score.
    const faces = Array.from({ length: found.rows }, (_, i) => Array.from(found.data32F.slice(i * 15, i * 15 + 15)));
    const face = faces.sort((p, q) => q[2] * q[3] - p[2] * p[3])[0];
    const points = [0, 1, 2, 3, 4].map((i) => [face[4 + i * 2], face[5 + i * 2]]);

    const [a, b, c, d, e, f] = SFace.similarity(points, SFace.TEMPLATE);
    const move = keep(cv.matFromArray(2, 3, cv.CV_64F, [a, c, e, b, d, f]));
    const crop = keep(new cv.Mat());
    cv.warpAffine(rgb, crop, move, new cv.Size(CROP, CROP));
    nets.sface.setInput(keep(cv.blobFromImage(crop, 1, new cv.Size(CROP, CROP), new cv.Scalar(0, 0, 0, 0), false, false)));
    const values = Array.from(keep(nets.sface.forward()).data32F);
    const length = Math.hypot(...values);
    return {
        box: { x: face[0], y: face[1], width: face[2], height: face[3] },
        feature: values.map((v) => v / length),
        crop: matToCanvas(crop)
    };
}

let loadedNets;
async function loadNets() {
    if (loadedNets) return loadedNets;
    const yunet = await modelFile('./models/yunet/yunet.onnx');
    const sface = await modelFile('../../models/sface/face_recognition_sface_int8.onnx');
    loadedNets = {
        yunet: new cv.FaceDetectorYN(yunet, '', new cv.Size(320, 320), 0.6, 0.3, 5000),
        sface: cv.readNetFromONNX(sface)
    };
    return loadedNets;
}

async function faceMatch(originals) {
    const images = originals.map(fit);
    const nets = await loadNets();
    return withMats((keep) => {
        const faces = images.map((image) => describeFace(keep, image, nets));
        const views = images.map((image, i) => {
            const canvas = copyCanvas(image);
            if (faces[i]) drawBox(canvas.getContext('2d'), faces[i].box, 'face');
            return { title: i ? 'Second' : 'First', canvas };
        });
        const missing = faces.findIndex((face) => !face);
        if (missing >= 0) {
            return { summary: `No face found in the ${missing ? 'second' : 'first'} photo.`, details: [], views, data: {} };
        }
        const distance = Math.hypot(...faces[0].feature.map((v, i) => v - faces[1].feature[i]));
        const verdict = distance <= SAME ? 'Probably the same person' : distance <= MAYBE ? 'Not sure' : 'Probably different people';
        return {
            summary: `${verdict}.`,
            details: [`Distance ${distance.toFixed(3)} (lower is more alike). Same: up to ${SAME}. Not sure: up to ${MAYBE}.`,
                'Below are the two aligned faces that were compared.'],
            views,
            crops: faces.map((face) => face.crop),
            data: { distance, verdict }
        };
    });
}

lab({ inputs: ['Upload first', 'Upload second'], samples: [], run: faceMatch });
