/* Keypoint matching shared by the geometry and matching pages. */
'use strict';

function matchFeatures(keep, first, second, kind, ratio = 0.75) {
    const detector = keep(new cv[kind]());
    if (kind === 'ORB') detector.setMaxFeatures(3000); // the default 500 is too few for small objects
    const describe = (image) => {
        const gray = readGray(keep, image);
        const points = keep(new cv.KeyPointVector());
        const descriptors = keep(new cv.Mat());
        detector.detectAndCompute(gray, keep(new cv.Mat()), points, descriptors);
        return { gray, points, descriptors };
    };
    const a = describe(first);
    const b = describe(second);
    const good = [];
    if (a.points.size() > 1 && b.points.size() > 1) {
        const matcher = keep(new cv.BFMatcher(cv.NORM_HAMMING, false));
        const pairs = keep(new cv.DMatchVectorVector());
        matcher.knnMatch(a.descriptors, b.descriptors, pairs, 2);
        for (let i = 0; i < pairs.size(); i++) {
            const pair = keep(pairs.get(i));
            // Lowe's ratio test: the best match must clearly beat the runner-up.
            if (pair.size() === 2 && pair.get(0).distance < ratio * pair.get(1).distance) good.push(pair.get(0));
        }
    }
    good.sort((x, y) => x.distance - y.distance);
    return { a, b, good };
}

function fitHomography(keep, { a, b, good }) {
    const from = keep(cv.matFromArray(good.length, 1, cv.CV_32FC2, good.flatMap((m) => { const p = a.points.get(m.queryIdx).pt; return [p.x, p.y]; })));
    const to = keep(cv.matFromArray(good.length, 1, cv.CV_32FC2, good.flatMap((m) => { const p = b.points.get(m.trainIdx).pt; return [p.x, p.y]; })));
    const mask = keep(new cv.Mat());
    const matrix = keep(cv.findHomography(from, to, cv.RANSAC, 3, mask));
    const inliers = matrix.empty() ? 0 : cv.countNonZero(mask);
    if (inliers < 8) return null;
    const project = (corners) => {
        const input = keep(cv.matFromArray(corners.length, 1, cv.CV_32FC2, corners.flat()));
        const output = keep(new cv.Mat());
        cv.perspectiveTransform(input, output, matrix);
        return corners.map((_, i) => [output.data32F[i * 2], output.data32F[i * 2 + 1]]);
    };
    return { matrix, inliers, mask, project };
}

function outline(canvas, corners, color = '#e5004c') {
    const g = canvas.getContext('2d');
    g.strokeStyle = color;
    g.lineWidth = Math.max(3, canvas.width / 200);
    g.beginPath();
    corners.forEach(([x, y]) => g.lineTo(x, y));
    g.closePath();
    g.stroke();
}
