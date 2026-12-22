'use strict';

function quadrants() {
    const canvas = makeCanvas(400, 300);
    const g = canvas.getContext('2d');
    [['#d00000', 0, 0], ['#00a000', 200, 0], ['#0040d0', 0, 150], ['#e0c000', 200, 150]].forEach(([c, x, y]) => { g.fillStyle = c; g.fillRect(x, y, 200, 150); });
    g.fillStyle = '#fff';
    g.font = 'bold 48px sans-serif';
    g.fillText('TOP', 40, 80);
    return canvas;
}

function second() {
    const canvas = makeCanvas(400, 300, '#000');
    const g = canvas.getContext('2d');
    g.fillStyle = '#606060';
    g.beginPath(); g.arc(200, 150, 100, 0, Math.PI * 2); g.fill();
    return canvas;
}

function basics([image, other], p) {
    return withMats((keep) => {
        const src = readRgb(keep, image);
        const out = keep(new cv.Mat());
        const original = photoView(`Original ${src.cols} x ${src.rows}`, image);
        const done = (summary, views, data) => ({ summary, views: [original, ...views], data: data || { width: out.cols, height: out.rows, pixel: out.rows ? [...out.ucharPtr(0, 0)] : null } });

        if (p.demo === 'crop') {
            const x = Math.min(src.cols - 1, Math.round((src.cols * p.x) / 100));
            const y = Math.min(src.rows - 1, Math.round((src.rows * p.y) / 100));
            const w = Math.max(1, Math.min(src.cols - x, Math.round((src.cols * p.w) / 100)));
            const h = Math.max(1, Math.min(src.rows - y, Math.round((src.rows * p.h) / 100)));
            keep(src.roi(new cv.Rect(x, y, w, h))).copyTo(out);
            return done(`Cropped ${out.cols} x ${out.rows} starting at x ${x}, y ${y}.`, [view('Cropped', out)]);
        }
        if (p.demo === 'resize') {
            const size = new cv.Size(Math.max(1, Math.round((src.cols * p.scale) / 100)), Math.max(1, Math.round((src.rows * p.scale) / 100)));
            cv.resize(src, out, size, 0, 0, p.scale < 100 ? cv.INTER_AREA : cv.INTER_CUBIC);
            return done(`Resized from ${src.cols} x ${src.rows} to ${out.cols} x ${out.rows}.`, [view('Resized', out)]);
        }
        if (p.demo === 'rotate') {
            const radians = (p.angle * Math.PI) / 180;
            const c = Math.abs(Math.cos(radians));
            const s = Math.abs(Math.sin(radians));
            const size = new cv.Size(Math.round(src.cols * c + src.rows * s), Math.round(src.cols * s + src.rows * c));
            const m = keep(cv.getRotationMatrix2D(new cv.Point(src.cols / 2, src.rows / 2), -p.angle, 1));
            m.doublePtr(0, 2)[0] += (size.width - src.cols) / 2;
            m.doublePtr(1, 2)[0] += (size.height - src.rows) / 2;
            cv.warpAffine(src, out, m, size, cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar(244, 245, 243));
            return done(`Rotated ${p.angle}° clockwise; the canvas grew to ${out.cols} x ${out.rows}.`, [view('Rotated', out)]);
        }
        if (p.demo === 'flip') {
            cv.flip(src, out, Number(p.axis));
            return done(`Flipped ${{ 1: 'left to right', 0: 'top to bottom', '-1': 'both ways' }[p.axis]}.`, [view('Flipped', out)]);
        }
        if (p.demo === 'channels') {
            const parts = keep(new cv.MatVector());
            cv.split(src, parts);
            const planes = [0, 1, 2].map((i) => keep(parts.get(i)));
            const merged = keep(new cv.MatVector());
            p.order.split('').forEach((letter) => merged.push_back(planes['RGB'.indexOf(letter)]));
            cv.merge(merged, out);
            return done(`Split into three channels and merged back in the order ${p.order}.`, [view(`Merged ${p.order}`, out), ...planes.map((m, i) => view(`${['Red', 'Green', 'Blue'][i]} channel`, m))]);
        }
        if (p.demo === 'math') {
            const b = readRgb(keep, other);
            const resized = b.cols !== src.cols || b.rows !== src.rows;
            if (resized) cv.resize(b, b, new cv.Size(src.cols, src.rows));
            const none = keep(new cv.Mat());
            if (p.op === 'add') cv.add(src, b, out, none, -1);
            else if (p.op === 'subtract') cv.subtract(src, b, out, none, -1);
            else cv.addWeighted(src, p.mix / 100, b, 1 - p.mix / 100, 0, out);
            const text = { add: 'Added pixel values (capped at 255).', subtract: 'Subtracted the second image (floored at 0).', blend: `Blended ${p.mix}% first with ${100 - p.mix}% second.` }[p.op];
            return done(text + (resized ? ' The second image was resized to match.' : ''), [photoView('Second', other), view('Result', out)]);
        }
        const spaces = {
            gray: [cv.COLOR_RGB2GRAY, ['Gray']], hsv: [cv.COLOR_RGB2HSV, ['Hue', 'Saturation', 'Value']],
            lab: [cv.COLOR_RGB2Lab, ['L lightness', 'a green-red', 'b blue-yellow']], ycrcb: [cv.COLOR_RGB2YCrCb, ['Y luma', 'Cr', 'Cb']]
        };
        const [code, names] = spaces[p.space];
        cv.cvtColor(src, out, code);
        const parts = keep(new cv.MatVector());
        cv.split(out, parts);
        const pixel = [...out.ucharPtr(0, 0)];
        return done(`Converted RGB to ${p.space.toUpperCase()}. The top-left pixel is (${pixel.join(', ')}).`, names.map((n, i) => view(n, keep(parts.get(i)))));
    });
}

lab({
    inputs: ['Upload image', { label: 'Upload second', show: ['math'] }],
    controls: [
        { id: 'demo', label: 'Operation', options: [['crop', 'Crop'], ['resize', 'Resize'], ['rotate', 'Rotate'], ['flip', 'Flip'], ['channels', 'Split and merge channels'], ['math', 'Add / subtract / blend'], ['colour', 'Colour spaces']] },
        { id: 'x', label: 'Left %', min: 0, max: 90, value: 0, show: ['crop'] },
        { id: 'y', label: 'Top %', min: 0, max: 90, value: 0, show: ['crop'] },
        { id: 'w', label: 'Width %', min: 5, max: 100, value: 50, show: ['crop'] },
        { id: 'h', label: 'Height %', min: 5, max: 100, value: 50, show: ['crop'] },
        { id: 'scale', label: 'Scale %', min: 10, max: 200, value: 50, show: ['resize'] },
        { id: 'angle', label: 'Angle', min: -180, max: 180, value: 90, show: ['rotate'] },
        { id: 'axis', label: 'Direction', options: [['1', 'Left to right'], ['0', 'Top to bottom'], ['-1', 'Both']], show: ['flip'] },
        { id: 'order', label: 'Channel order', options: [['BGR', 'BGR (swap red and blue)'], ['RGB', 'RGB (unchanged)'], ['GRB', 'GRB']], show: ['channels'] },
        { id: 'op', label: 'Calculation', options: [['add', 'Add'], ['subtract', 'Subtract'], ['blend', 'Blend']], show: ['math'] },
        { id: 'mix', label: 'First image %', min: 0, max: 100, value: 50, show: ['math'] },
        { id: 'space', label: 'Colour space', options: [['hsv', 'HSV'], ['gray', 'Gray'], ['lab', 'Lab'], ['ycrcb', 'YCrCb']], show: ['colour'] }
    ],
    samples: [{ label: 'Sample: four colours', make: () => ({ images: [quadrants(), second()] }) }],
    run: basics
});
