'use strict';

const SQUARE = [[-0.5, 0.5, 0], [0.5, 0.5, 0], [0.5, -0.5, 0], [-0.5, -0.5, 0]];
const POSE = { yaw: 30, distance: 4 };

const camera = (keep, w, h) => keep(cv.matFromArray(3, 3, cv.CV_64F, [w, 0, w / 2, 0, w, h / 2, 0, 0, 1]));

/** A marker seen by a camera turned `yaw` degrees, so the answer is known. */
function poseSample() {
    const w = 640;
    const h = 480;
    const a = (POSE.yaw * Math.PI) / 180;
    const corners = SQUARE.map(([x, y]) => {
        const depth = POSE.distance + x * Math.sin(a);
        return [w / 2 + (w * x * Math.cos(a)) / depth, h / 2 - (w * y) / depth];
    });
    const photo = withMats((keep) => {
        const page = makeCanvas(280, 280, '#fff');
        page.getContext('2d').drawImage(markerCanvas(7, 200), 40, 40);
        const src = keep(cv.imread(page));
        const from = keep(cv.matFromArray(4, 1, cv.CV_32FC2, [40, 40, 240, 40, 240, 240, 40, 240]));
        const to = keep(cv.matFromArray(4, 1, cv.CV_32FC2, corners.flat()));
        const out = keep(new cv.Mat());
        cv.warpPerspective(src, out, keep(cv.getPerspectiveTransform(from, to)), new cv.Size(w, h), cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar(150, 160, 165, 255));
        return matToCanvas(out);
    });
    return { images: [photo], truth: POSE };
}

function solve([image], p, memory, rerun) {
    return withMats((keep) => {
        const marked = copyCanvas(image);
        const g = marked.getContext('2d');
        memory.taps = memory.taps || [];
        const marker = memory.taps.length ? null : findMarkers(keep, image)[0];
        const corners = marker ? marker.corners : memory.taps;
        const onTap = (point) => {
            if (memory.taps.length === 4) memory.taps = [];
            memory.taps.push([point.x, point.y]);
            rerun();
        };
        const redo = el('p');
        g.fillStyle = '#e5004c';
        memory.taps.forEach(([x, y], i) => { g.beginPath(); g.arc(x, y, Math.max(5, image.width / 90), 0, Math.PI * 2); g.fill(); g.fillText(i + 1, x + 10, y); });
        if (corners.length < 4) {
            return {
                summary: `No marker found. Tap the 4 corners of any square: top-left, top-right, bottom-right, bottom-left (${corners.length} of 4).`,
                views: [view('Tap the corners', marked, { onTap })],
                data: { found: false }
            };
        }
        const object = keep(cv.matFromArray(4, 3, cv.CV_64F, SQUARE.flat()));
        const points = keep(cv.matFromArray(4, 2, cv.CV_64F, corners.flat()));
        const k = camera(keep, image.width, image.height);
        const distortion = keep(cv.Mat.zeros(4, 1, cv.CV_64F));
        const rvec = keep(new cv.Mat());
        const tvec = keep(new cv.Mat());
        cv.solvePnP(object, points, k, distortion, rvec, tvec, false, cv.SOLVEPNP_ITERATIVE);
        const axes = keep(cv.matFromArray(4, 3, cv.CV_64F, [0, 0, 0, 0.8, 0, 0, 0, 0.8, 0, 0, 0, 0.8]));
        const projected = keep(new cv.Mat());
        cv.projectPoints(axes, rvec, tvec, k, distortion, projected);
        const at = (i) => [projected.data64F[i * 2], projected.data64F[i * 2 + 1]];
        outline(marked, corners, '#0a7cff');
        ['#e5004c', '#00a04a', '#1040ff'].forEach((color, i) => {
            g.strokeStyle = color;
            g.lineWidth = Math.max(4, image.width / 150);
            g.beginPath();
            g.moveTo(...at(0));
            g.lineTo(...at(i + 1));
            g.stroke();
        });
        const rotation = keep(new cv.Mat());
        cv.Rodrigues(rvec, rotation);
        const r = (i, j) => rotation.doubleAt(i, j);
        // Angles of the square's facing direction; a square seen head-on reads 0, 0, 0.
        const degrees = (v) => Math.round((v * 1800) / Math.PI) / 10;
        const flip = [[r(0, 0), r(0, 1), r(0, 2)], [-r(1, 0), -r(1, 1), -r(1, 2)], [-r(2, 0), -r(2, 1), -r(2, 2)]];
        const yaw = degrees(Math.asin(Math.max(-1, Math.min(1, -flip[2][0]))));
        const pitch = degrees(Math.atan2(flip[2][1], flip[2][2]));
        const roll = degrees(Math.atan2(flip[1][0], flip[0][0]));
        const t = [0, 1, 2].map((i) => tvec.doubleAt(i, 0));
        const distance = Math.hypot(...t);
        return {
            summary: `The square is turned ${Math.abs(yaw)}° sideways, tipped ${Math.abs(pitch)}°, rolled ${Math.abs(roll)}°.`,
            details: [`Distance to its centre: ${distance.toFixed(2)} times the square's side.`, 'Assumes a lens with focal length equal to the image width and no distortion, so angles and distance are estimates.', marker ? `Corners came from ArUco marker ${marker.id}.` : 'Corners were tapped by you. Tap again to start over.'],
            views: [view('Pose (red X, green Y, blue out of the square)', marked, marker ? {} : { onTap })],
            data: { found: true, yaw, pitch, roll, distance }
        };
    });
}

lab({
    samples: [{ label: 'Sample: turned marker', make: poseSample }],
    run: solve
});
