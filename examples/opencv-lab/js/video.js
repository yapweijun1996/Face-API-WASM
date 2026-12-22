/* Background subtraction, optical flow, MeanShift, CamShift and TrackerMIL. */
'use strict';

function hueImage(keep, frame) {
    const rgb = keep(new cv.Mat());
    cv.cvtColor(keep(cv.imread(frame)), rgb, cv.COLOR_RGBA2RGB);
    const hsv = keep(new cv.Mat());
    cv.cvtColor(rgb, hsv, cv.COLOR_RGB2HSV);
    return hsv;
}

videoLab({
    selectable: true,
    controls: [
        { id: 'demo', label: 'Analysis', options: [['background', 'Background subtraction'], ['lk', 'Optical flow: tracked points'], ['farneback', 'Optical flow: every area'], ['meanshift', 'MeanShift tracking'], ['camshift', 'CamShift tracking'], ['mil', 'TrackerMIL']] },
        { id: 'sensitivity', label: 'Ignore differences below', min: 4, max: 100, value: 16, show: ['background'] }
    ],
    create(params, box, truth) {
        const canvas = makeCanvas(1, 1);
        const kept = [];
        const hold = (mat) => (kept.push(mat), mat);
        let previous = null;
        let points = null;
        let tracker = null;
        let histogram = null;
        let region = null;

        // The box to follow: the one you dragged, else the ball in the sample, else the middle.
        const startBox = (frame) => {
            const r = box || (truth ? { x: truth.x - truth.r, y: truth.y - truth.r, width: truth.r * 2, height: truth.r * 2 }
                : { x: frame.width * 0.35, y: frame.height * 0.35, width: frame.width * 0.3, height: frame.height * 0.3 });
            const x = Math.max(0, Math.round(r.x));
            const y = Math.max(0, Math.round(r.y));
            return new cv.Rect(x, y, Math.min(frame.width - x, Math.round(r.width)), Math.min(frame.height - y, Math.round(r.height)));
        };
        const shown = (frame) => {
            canvas.width = frame.width;
            canvas.height = frame.height;
            const g = canvas.getContext('2d');
            g.drawImage(frame, 0, 0);
            return g;
        };
        const centre = (r) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
        const rectangle = (g, r) => { g.strokeStyle = '#00ff99'; g.lineWidth = 3; g.strokeRect(r.x, r.y, r.width, r.height); };

        const steps = {
            background(frame) {
                return withMats((keep) => {
                    tracker = tracker || hold(new cv.BackgroundSubtractorMOG2(200, params.sensitivity, false));
                    const rgb = keep(new cv.Mat());
                    cv.cvtColor(keep(cv.imread(frame)), rgb, cv.COLOR_RGBA2RGB);
                    const mask = keep(new cv.Mat());
                    tracker.apply(rgb, mask);
                    cv.morphologyEx(mask, mask, cv.MORPH_OPEN, keep(cv.Mat.ones(3, 3, cv.CV_8U)));
                    const share = cv.countNonZero(mask) / (mask.rows * mask.cols);
                    cv.imshow(canvas, mask);
                    return { canvas, text: `Moving pixels (white): ${(share * 100).toFixed(1)}%. The first second is used to learn the background.`, data: { share } };
                });
            },
            lk(frame) {
                return withMats((keep) => {
                    const gray = keep(new cv.Mat());
                    cv.cvtColor(keep(cv.imread(frame)), gray, cv.COLOR_RGBA2GRAY);
                    const g = shown(frame);
                    let moving = 0;
                    let count = 0;
                    if (points && points.rows) {
                        const next = keep(new cv.Mat());
                        const status = keep(new cv.Mat());
                        cv.calcOpticalFlowPyrLK(previous, gray, points, next, status, keep(new cv.Mat()), new cv.Size(21, 21), 3);
                        const alive = [];
                        for (let i = 0; i < status.rows; i++) {
                            if (!status.data[i]) continue;
                            const [x0, y0] = [points.data32F[i * 2], points.data32F[i * 2 + 1]];
                            const [x, y] = [next.data32F[i * 2], next.data32F[i * 2 + 1]];
                            alive.push(x, y);
                            const moved = Math.hypot(x - x0, y - y0) > 0.7;
                            if (moved) moving++;
                            g.strokeStyle = g.fillStyle = moved ? '#ffe000' : '#00ff99';
                            g.lineWidth = 2;
                            g.beginPath(); g.moveTo(x, y); g.lineTo(x - (x - x0) * 5, y - (y - y0) * 5); g.stroke();
                            g.fillRect(x - 2, y - 2, 4, 4);
                        }
                        count = alive.length / 2;
                        points.delete();
                        points = cv.matFromArray(count, 1, cv.CV_32FC2, alive);
                    }
                    // Pick fresh corners now and then, or when most are lost.
                    if (!points || points.rows < 40 || state.sinceCorners > 30) {
                        if (points) points.delete();
                        points = new cv.Mat();
                        cv.goodFeaturesToTrack(gray, points, 150, 0.02, 8);
                        state.sinceCorners = 0;
                    }
                    state.sinceCorners++;
                    if (previous) previous.delete();
                    previous = gray.clone();
                    return { canvas, text: `${count} points followed, ${moving} moving (yellow; tails exaggerated 5x).`, data: { count, moving } };
                });
            },
            farneback(frame) {
                return withMats((keep) => {
                    const gray = keep(new cv.Mat());
                    cv.cvtColor(keep(cv.imread(frame)), gray, cv.COLOR_RGBA2GRAY);
                    const g = shown(frame);
                    let fastest = 0;
                    if (previous) {
                        const flow = keep(new cv.Mat());
                        cv.calcOpticalFlowFarneback(previous, gray, flow, 0.5, 3, 15, 3, 5, 1.2, 0);
                        g.strokeStyle = '#ffe000';
                        g.lineWidth = 2;
                        for (let y = 8; y < gray.rows; y += 16) {
                            for (let x = 8; x < gray.cols; x += 16) {
                                const i = (y * gray.cols + x) * 2;
                                const dx = flow.data32F[i];
                                const dy = flow.data32F[i + 1];
                                const speed = Math.hypot(dx, dy);
                                fastest = Math.max(fastest, speed);
                                if (speed > 0.7) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx * 4, y + dy * 4); g.stroke(); }
                            }
                        }
                        previous.delete();
                    }
                    previous = gray.clone();
                    return { canvas, text: `Fastest motion: ${fastest.toFixed(1)} px per frame.`, data: { fastest } };
                });
            },
            meanshift: (frame) => shift(frame, false),
            camshift: (frame) => shift(frame, true),
            mil(frame) {
                return withMats((keep) => {
                    const rgb = keep(new cv.Mat());
                    cv.cvtColor(keep(cv.imread(frame)), rgb, cv.COLOR_RGBA2RGB);
                    if (!tracker) {
                        tracker = hold(new cv.TrackerMIL());
                        region = startBox(frame);
                        tracker.init(rgb, region);
                    } else {
                        const [found, next] = tracker.update(rgb);
                        if (found) region = next;
                    }
                    rectangle(shown(frame), region);
                    return { canvas, text: `TrackerMIL box centre ${Math.round(centre(region).x)}, ${Math.round(centre(region).y)}. Drag a box on the picture to follow something else.`, data: centre(region) };
                });
            }
        };

        function shift(frame, adapt) {
            return withMats((keep) => {
                const hsv = hueImage(keep, frame);
                const planes = keep(new cv.MatVector());
                planes.push_back(hsv);
                if (!histogram) {
                    region = startBox(frame);
                    const roi = keep(hsv.roi(region));
                    const low = keep(new cv.Mat(roi.rows, roi.cols, roi.type(), [0, 60, 32, 0]));
                    const high = keep(new cv.Mat(roi.rows, roi.cols, roi.type(), [180, 255, 255, 0]));
                    const mask = keep(new cv.Mat());
                    cv.inRange(roi, low, high, mask);
                    if (cv.countNonZero(mask) < 20) {
                        shown(frame);
                        rectangle(canvas.getContext('2d'), region);
                        return { canvas, text: 'No colour in the box to follow. Drag a box around a colourful object.', data: { noColour: true } };
                    }
                    const list = keep(new cv.MatVector());
                    list.push_back(roi);
                    histogram = hold(new cv.Mat());
                    cv.calcHist(list, [0], mask, histogram, [180], [0, 180]);
                    cv.normalize(histogram, histogram, 0, 255, cv.NORM_MINMAX);
                }
                const likely = keep(new cv.Mat());
                cv.calcBackProject(planes, [0], histogram, likely, [0, 180], 1);
                // Ignore dull pixels, whose hue is meaningless.
                const low = keep(new cv.Mat(hsv.rows, hsv.cols, hsv.type(), [0, 60, 32, 0]));
                const high = keep(new cv.Mat(hsv.rows, hsv.cols, hsv.type(), [180, 255, 255, 0]));
                const colourful = keep(new cv.Mat());
                cv.inRange(hsv, low, high, colourful);
                cv.bitwise_and(likely, colourful, likely);
                const stop = new cv.TermCriteria(cv.TERM_CRITERIA_EPS | cv.TERM_CRITERIA_COUNT, 10, 1);
                const g = shown(frame);
                let spot;
                if (adapt) {
                    const [turned, next] = cv.CamShift(likely, region, stop);
                    if (next.width > 1 && next.height > 1) region = next;
                    const corners = cv.rotatedRectPoints(turned);
                    g.strokeStyle = '#00ff99';
                    g.lineWidth = 3;
                    g.beginPath(); corners.forEach((c) => g.lineTo(c.x, c.y)); g.closePath(); g.stroke();
                    spot = turned.center;
                } else {
                    [, region] = cv.meanShift(likely, region, stop);
                    rectangle(g, region);
                    spot = centre(region);
                }
                return { canvas, text: `${adapt ? 'CamShift' : 'MeanShift'} follows the colour in the box. Centre ${Math.round(spot.x)}, ${Math.round(spot.y)}. Drag a box to pick another colour.`, data: { x: spot.x, y: spot.y } };
            });
        }

        const state = { sinceCorners: 0 };
        return {
            step: (_, frame) => steps[params.demo](frame),
            dispose() {
                kept.forEach((mat) => mat.delete());
                if (previous) previous.delete();
                if (points) points.delete();
            }
        };
    }
});
