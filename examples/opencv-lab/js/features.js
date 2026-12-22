'use strict';

const OBJECT = { x: 210, y: 150, width: 220, height: 180 };

/** An object cut from a scene, and a second picture where it is moved and rotated. */
function objectSample() {
    const scene = sceneSample();
    const object = makeCanvas(OBJECT.width, OBJECT.height);
    object.getContext('2d').drawImage(scene, OBJECT.x, OBJECT.y, OBJECT.width, OBJECT.height, 0, 0, OBJECT.width, OBJECT.height);
    const target = sceneSample(640, 480, 99);
    const g = target.getContext('2d');
    g.translate(360, 250);
    g.rotate(0.45);
    g.scale(1.15, 1.15);
    g.drawImage(object, -OBJECT.width / 2, -OBJECT.height / 2);
    const c = Math.cos(0.45) * 1.15;
    const s = Math.sin(0.45) * 1.15;
    const corners = [[-110, -90], [110, -90], [110, 90], [-110, 90]].map(([x, y]) => [360 + x * c - y * s, 250 + x * s + y * c]);
    return { images: [object, target], truth: { corners } };
}

function compare([object, scene], p) {
    return withMats((keep) => {
        const match = matchFeatures(keep, object, scene, p.demo, p.ratio / 100);
        const fit = match.good.length >= 8 ? fitHomography(keep, match) : null;
        const height = Math.max(object.height, scene.height);
        const canvas = makeCanvas(object.width + scene.width, height, '#222');
        const g = canvas.getContext('2d');
        g.drawImage(object, 0, 0);
        g.drawImage(scene, object.width, 0);
        g.lineWidth = 1;
        match.good.slice(0, 60).forEach((m, i) => {
            const a = match.a.points.get(m.queryIdx).pt;
            const b = match.b.points.get(m.trainIdx).pt;
            g.strokeStyle = `hsl(${(i * 47) % 360} 90% 55%)`;
            g.beginPath();
            g.moveTo(a.x, a.y);
            g.lineTo(b.x + object.width, b.y);
            g.stroke();
        });
        const found = copyCanvas(scene);
        const corners = fit && fit.project([[0, 0], [object.width, 0], [object.width, object.height], [0, object.height]]);
        if (corners) outline(found, corners);
        return {
            summary: corners ? `Object found: ${fit.inliers} of ${match.good.length} matches agree.` : `Object not found (${match.good.length} weak matches).`,
            details: [`${p.demo} keypoints: ${match.a.points.size()} in the object, ${match.b.points.size()} in the scene. The first 60 good matches are drawn.`],
            views: [view('Where it is', found), view('Matching points', canvas)],
            data: { good: match.good.length, inliers: fit ? fit.inliers : 0, corners }
        };
    });
}

lab({
    inputs: ['Upload object', 'Upload scene'],
    controls: [
        { id: 'demo', label: 'Method', options: [['ORB', 'ORB'], ['AKAZE', 'AKAZE'], ['BRISK', 'BRISK']] },
        { id: 'ratio', label: 'Match strictness (lower is stricter) %', min: 50, max: 95, value: 75 }
    ],
    samples: [{ label: 'Sample: rotated object', make: objectSample }],
    run: compare
});
