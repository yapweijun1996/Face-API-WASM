/* The YuNet + SFace pipeline, shared by the page and face-worker.js. Needs common.js and SFace.js. */
'use strict';

const CROP = 112; // SFace input size

/** Largest face in the ImageData: box, 5 points, aligned 112x112 crop and normalised feature. */
function describeFace(keep, pixels, nets) {
    const rgba = keep(cv.matFromImageData(pixels));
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
    const shown = keep(new cv.Mat());
    cv.cvtColor(crop, shown, cv.COLOR_RGB2RGBA);
    return {
        box: { x: face[0], y: face[1], width: face[2], height: face[3] },
        points,
        feature: values.map((v) => v / length),
        crop: { data: new Uint8ClampedArray(shown.data), width: CROP, height: CROP }
    };
}

const describeAll = (images, nets) => withMats((keep) => images.map((pixels) => describeFace(keep, pixels, nets)));

let loadedNets;
/** `base` leads from the caller to the lab folder: '' for the page, '../' for the worker. */
async function loadNets(base = '') {
    if (loadedNets) return loadedNets;
    const yunet = await modelFile(`${base}./models/yunet/yunet.onnx`);
    const sface = await modelFile(`${base}../../models/sface/face_recognition_sface_int8.onnx`);
    loadedNets = {
        yunet: new cv.FaceDetectorYN(yunet, '', new cv.Size(320, 320), 0.6, 0.3, 5000),
        sface: cv.readNetFromONNX(sface)
    };
    return loadedNets;
}
