/* Find a sheet of paper in a photo and flatten it. Needs a ready `cv` (OpenCV.js). */
'use strict';

/** Corners as top-left, top-right, bottom-right, bottom-left. */
function orderCorners(points) {
    const bySum = [...points].sort((a, b) => a.x + a.y - (b.x + b.y));
    const byDiff = [...points].sort((a, b) => a.y - a.x - (b.y - b.x));
    return [bySum[0], byDiff[0], bySum[3], byDiff[3]];
}

/** Largest convex four-cornered outline covering at least 15% of the image. */
function largestQuad(mask) {
    const contours = new cv.MatVector();
    const hierarchy = new cv.Mat();
    cv.findContours(mask, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);
    let best = null;
    let bestArea = mask.rows * mask.cols * 0.15;
    for (let i = 0; i < contours.size(); i++) {
        const contour = contours.get(i);
        const quad = new cv.Mat();
        cv.approxPolyDP(contour, quad, 0.02 * cv.arcLength(contour, true), true);
        const area = Math.abs(cv.contourArea(quad));
        // An outline that fills the whole frame is the photo's own border.
        if (quad.rows === 4 && area > bestArea && area < mask.rows * mask.cols * 0.98 && cv.isContourConvex(quad)) {
            bestArea = area;
            best = [0, 1, 2, 3].map((k) => ({ x: quad.data32S[k * 2], y: quad.data32S[k * 2 + 1] }));
        }
        quad.delete();
        contour.delete();
    }
    contours.delete();
    hierarchy.delete();
    return best && orderCorners(best);
}

/** Corners of the paper in the pixels of `source`, or null. */
function findPaper(source) {
    const full = cv.imread(source);
    const scale = Math.min(1, 800 / Math.max(full.rows, full.cols));
    const small = new cv.Mat();
    const gray = new cv.Mat();
    const mask = new cv.Mat();
    const kernel = cv.Mat.ones(3, 3, cv.CV_8U);
    cv.resize(full, small, new cv.Size(Math.round(full.cols * scale), Math.round(full.rows * scale)), 0, 0, cv.INTER_AREA);
    cv.cvtColor(small, gray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0);
    // First by edges; if the outline is broken, by bright paper against a darker table.
    cv.Canny(gray, mask, 50, 150);
    cv.dilate(mask, mask, kernel);
    let quad = largestQuad(mask);
    if (!quad) {
        cv.threshold(gray, mask, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
        quad = largestQuad(mask);
    }
    [full, small, gray, mask, kernel].forEach((m) => m.delete());
    return quad && quad.map((p) => ({ x: p.x / scale, y: p.y / scale }));
}

/** Draw the paper inside `corners` as a flat rectangle on `target`. */
function flatten(source, corners, target) {
    const [tl, tr, br, bl] = corners;
    const length = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const width = Math.round(Math.max(length(tl, tr), length(bl, br)));
    const height = Math.round(Math.max(length(tl, bl), length(tr, br)));
    const from = cv.matFromArray(4, 1, cv.CV_32FC2, corners.flatMap((p) => [p.x, p.y]));
    const to = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, width, 0, width, height, 0, height]);
    const matrix = cv.getPerspectiveTransform(from, to);
    const image = cv.imread(source);
    const out = new cv.Mat();
    cv.warpPerspective(image, out, matrix, new cv.Size(width, height));
    cv.imshow(target, out);
    [from, to, matrix, image, out].forEach((m) => m.delete());
}
