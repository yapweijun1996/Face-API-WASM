'use strict';

const WARP = { corners: [[60, 30], [590, 80], [560, 450], [30, 400]] };

/** The scene and a tilted "photo" of it, with the true corner positions. */
function homographySample() {
    const scene = sceneSample();
    const photo = withMats((keep) => {
        const src = keep(cv.imread(scene));
        const from = keep(cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, 640, 0, 640, 480, 0, 480]));
        const to = keep(cv.matFromArray(4, 1, cv.CV_32FC2, WARP.corners.flat()));
        const out = keep(new cv.Mat());
        cv.warpPerspective(src, out, keep(cv.getPerspectiveTransform(from, to)), new cv.Size(640, 480), cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar(90, 90, 90, 255));
        return matToCanvas(out);
    });
    return { images: [scene, photo], truth: WARP };
}

function geometry([image, other], p) {
    return withMats((keep) => {
        const src = keep(cv.imread(image));
        const { cols: w, rows: h } = src;
        const size = new cv.Size(w, h);
        const out = keep(new cv.Mat());
        const grey = new cv.Scalar(90, 90, 90, 255);
        const points = (list) => keep(cv.matFromArray(list.length, 1, cv.CV_32FC2, list.flat()));
        if (p.demo === 'affine') {
            const shear = p.shear / 100;
            const m = keep(cv.matFromArray(2, 3, cv.CV_64F, [p.scale / 100, shear, p.tx, 0, p.scale / 100, p.ty]));
            cv.warpAffine(src, out, m, size, cv.INTER_LINEAR, cv.BORDER_CONSTANT, grey);
            return { summary: 'Affine transform: parallel lines stay parallel.', details: [`Matrix rows: [${p.scale / 100}, ${shear}, ${p.tx}] and [0, ${p.scale / 100}, ${p.ty}]`], views: [photoView('Input', image), view('Affine result', out)], data: { pixel: [...out.ucharPtr(Math.min(h - 1, Math.max(0, p.ty)), Math.min(w - 1, Math.max(0, p.tx)))] } };
        }
        if (p.demo === 'perspective') {
            const d = (p.tilt / 100) * w;
            const m = keep(cv.getPerspectiveTransform(points([[0, 0], [w, 0], [w, h], [0, h]]), points([[d, 0], [w - d, 0], [w, h], [0, h]])));
            cv.warpPerspective(src, out, m, size, cv.INTER_LINEAR, cv.BORDER_CONSTANT, grey);
            return { summary: `Perspective transform: the top edge is pulled in by ${Math.round(d)} px on each side.`, views: [photoView('Input', image), view('Perspective result', out)], data: { inset: d } };
        }
        if (p.demo === 'remap') {
            const mapX = keep(new cv.Mat(h, w, cv.CV_32FC1));
            const mapY = keep(new cv.Mat(h, w, cv.CV_32FC1));
            for (let y = 0; y < h; y++) {
                for (let x = 0; x < w; x++) {
                    mapX.data32F[y * w + x] = p.mode === 'mirror' ? w - 1 - x : x + p.amplitude * Math.sin((2 * Math.PI * y) / p.wave);
                    mapY.data32F[y * w + x] = p.mode === 'mirror' ? y : y + p.amplitude * Math.sin((2 * Math.PI * x) / p.wave);
                }
            }
            cv.remap(src, out, mapX, mapY, cv.INTER_LINEAR, cv.BORDER_REFLECT, grey);
            return { summary: 'Remap: every output pixel is fetched from a position you choose.', views: [photoView('Input', image), view('Remapped', out)], data: { first: [...out.ucharPtr(0, 0)] } };
        }

        const second = keep(cv.imread(other));
        const match = matchFeatures(keep, image, other, 'ORB');
        const views = [photoView('First (reference)', image), photoView('Second', other)];
        if (match.good.length < 8) return { summary: 'Not enough matching points to link the two images.', views, data: { inliers: 0 } };
        const fit = fitHomography(keep, match);
        if (!fit) return { summary: 'No consistent mapping was found between the images.', views, data: { inliers: 0 } };
        const inverse = keep(new cv.Mat());
        cv.invert(fit.matrix, inverse, cv.DECOMP_LU);
        cv.warpPerspective(second, out, inverse, size, cv.INTER_LINEAR, cv.BORDER_CONSTANT, grey);
        const corners = fit.project([[0, 0], [w, 0], [w, h], [0, h]]);
        outline(views[1].canvas, corners);
        return {
            summary: `Images linked: ${fit.inliers} of ${match.good.length} point pairs agree.`,
            details: ['The outline shows where the first image sits inside the second.', 'The third view is the second image warped back onto the first.'],
            views: [...views, view('Second, aligned to first', out)],
            data: { inliers: fit.inliers, corners }
        };
    });
}

lab({
    inputs: ['Upload image', { label: 'Upload second', show: ['homography'] }],
    controls: [
        { id: 'demo', label: 'Demo', options: [['affine', 'Affine'], ['perspective', 'Perspective'], ['remap', 'Remap'], ['homography', 'Homography between two images']] },
        { id: 'scale', label: 'Scale %', min: 30, max: 150, value: 80, show: ['affine'] },
        { id: 'shear', label: 'Shear %', min: -50, max: 50, value: 20, show: ['affine'] },
        { id: 'tx', label: 'Shift right px', min: 0, max: 200, value: 40, show: ['affine'] },
        { id: 'ty', label: 'Shift down px', min: 0, max: 200, value: 30, show: ['affine'] },
        { id: 'tilt', label: 'Tilt %', min: 0, max: 40, value: 20, show: ['perspective'] },
        { id: 'mode', label: 'Map', options: [['wave', 'Waves'], ['mirror', 'Mirror']], show: ['remap'] },
        { id: 'amplitude', label: 'Wave height', min: 0, max: 40, value: 12, show: ['remap'] },
        { id: 'wave', label: 'Wave length', min: 30, max: 300, value: 120, show: ['remap'] }
    ],
    samples: [{ label: 'Sample: made-up scene', make: homographySample }],
    run: geometry
});
