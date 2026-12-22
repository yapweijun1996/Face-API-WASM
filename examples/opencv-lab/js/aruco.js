'use strict';

function markerSample() {
    const canvas = makeCanvas(640, 420, '#e9e6de');
    const g = canvas.getContext('2d');
    const placed = [[3, 70, 60, 0], [17, 370, 90, 0.35], [42, 190, 250, -0.2]];
    placed.forEach(([id, x, y, angle]) => {
        g.save();
        g.translate(x + 65, y + 65);
        g.rotate(angle);
        g.fillStyle = '#fff';
        g.fillRect(-82, -82, 164, 164);
        g.drawImage(markerCanvas(id, 130), -65, -65);
        g.restore();
    });
    return { images: [canvas], truth: { ids: placed.map((m) => m[0]), centres: placed.map(([, x, y]) => [x + 65, y + 65]) } };
}

lab({
    samples: [{ label: 'Sample: three markers', make: markerSample }],
    run: ([image]) => withMats((keep) => {
        const markers = findMarkers(keep, image).sort((a, b) => a.id - b.id);
        const marked = copyCanvas(image);
        const g = marked.getContext('2d');
        markers.forEach((m) => {
            outline(marked, m.corners);
            g.fillStyle = '#0a7cff';
            g.font = `bold ${Math.max(18, image.width / 28)}px sans-serif`;
            g.textAlign = 'center';
            g.fillText(`id ${m.id}`, (m.corners[0][0] + m.corners[2][0]) / 2, (m.corners[0][1] + m.corners[2][1]) / 2);
        });
        return {
            summary: markers.length ? `${markers.length} marker${markers.length === 1 ? '' : 's'}: id ${markers.map((m) => m.id).join(', ')}.` : 'No marker found.',
            details: ['Dictionary 4x4_50. Each marker needs a white margin around its black border.'],
            views: [view('Markers', marked), view('Marker 7, to print or show on another screen', markerCanvas(7, 240))],
            data: { markers }
        };
    })
});
