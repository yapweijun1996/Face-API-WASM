'use strict';

function scene(changed) {
    const page = makeCanvas(900, 600, '#dcebf5');
    const g = page.getContext('2d');
    const box = (color, x, y, w, h) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
    const dot = (color, x, y, r) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
    box('#7fae5a', 0, 430, 900, 170);
    box('#c96f4a', 120, 250, 260, 200);
    box('#7a3b2e', 100, 215, 300, 40);
    box('#5a3a22', 220, 350, 60, 100);
    box('#fff', 140, 290, 60, 50);
    box(changed ? '#f2c200' : '#fff', 300, 290, 60, 50); // 1: window colour
    dot(changed ? '#dcebf5' : '#fff', 560, 100, 40); //     2: cloud removed
    dot('#f6b800', 790, 90, 50);
    box('#6b4a2b', 640, 330, 30, 130);
    dot('#2e7d42', 655, 300, changed ? 90 : 70); //         3: bigger tree
    if (changed) dot('#d0342c', 480, 500, 22); //           4: new ball
    box(changed ? '#e8e8e8' : '#444', 760, 480, 60, 30); // 5: block colour
    return page;
}

function sampleDiff() {
    const truth = [
        { x: 300, y: 290, width: 60, height: 50 },
        { x: 520, y: 60, width: 80, height: 80 },
        { x: 565, y: 210, width: 180, height: 180 },
        { x: 458, y: 478, width: 44, height: 44 },
        { x: 760, y: 480, width: 60, height: 30 }
    ];
    return { images: [scene(false), scene(true)], truth: { regions: truth } };
}

function compare([first, second]) {
    return withMats((keep) => {
        const a = keep(cv.imread(first));
        const b = keep(cv.imread(second));
        const resized = a.cols !== b.cols || a.rows !== b.rows;
        if (resized) cv.resize(b, b, new cv.Size(a.cols, a.rows), 0, 0, cv.INTER_AREA);
        cv.GaussianBlur(a, a, new cv.Size(3, 3), 0);
        cv.GaussianBlur(b, b, new cv.Size(3, 3), 0);
        const diff = keep(new cv.Mat());
        cv.absdiff(a, b, diff);
        const channels = keep(new cv.MatVector());
        cv.split(diff, channels);
        const strongest = keep(channels.get(0));
        for (let i = 1; i < 3; i++) cv.max(strongest, keep(channels.get(i)), strongest);
        const mask = keep(new cv.Mat());
        cv.threshold(strongest, mask, 30, 255, cv.THRESH_BINARY);
        const changed = cv.countNonZero(mask) / (mask.rows * mask.cols);
        const joined = keep(new cv.Mat());
        cv.morphologyEx(mask, joined, cv.MORPH_CLOSE, keep(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(11, 11))));
        const contours = keep(new cv.MatVector());
        cv.findContours(joined, contours, keep(new cv.Mat()), cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
        const regions = [];
        for (let i = 0; i < contours.size(); i++) {
            const r = cv.boundingRect(keep(contours.get(i)));
            if (r.width * r.height >= 40) regions.push(r);
        }
        regions.sort((p, q) => p.y - q.y || p.x - q.x);
        const views = [['First', first], ['Second', second]].map(([title, image]) => {
            const canvas = makeCanvas(a.cols, a.rows);
            const g = canvas.getContext('2d');
            g.drawImage(image, 0, 0, a.cols, a.rows);
            regions.forEach((r, i) => drawBox(g, r, String(i + 1)));
            return { title, canvas };
        });
        views.push({ title: 'Changed pixels', canvas: matToCanvas(mask) });
        return {
            summary: regions.length ? `${regions.length} changed area${regions.length === 1 ? '' : 's'} found.` : 'No visible difference.',
            details: [`${(changed * 100).toFixed(2)}% of pixels changed.`, ...(resized ? ['The images differ in size; the second was resized to match, which can add false differences.'] : [])],
            views,
            data: { regions, changed }
        };
    });
}

lab({ inputs: ['Upload first', 'Upload second'], samples: [{ label: 'Sample: 5 changes', make: sampleDiff }], run: compare });
