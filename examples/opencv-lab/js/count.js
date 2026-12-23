'use strict';

/** 8 to 23 separate shapes, at most one per grid cell so they never touch. */
function shapesSample() {
    const page = makeCanvas(900, 700, '#f3f1ea');
    const g = page.getContext('2d');
    const free = Array.from({ length: 30 }, (_, i) => i);
    const total = 8 + Math.floor(Math.random() * 16);
    const centres = [];
    for (let i = 0; i < total; i++) {
        const cell = free.splice(Math.floor(Math.random() * free.length), 1)[0];
        const x = (cell % 6) * 150 + 75 + (Math.random() - 0.5) * 30;
        const y = Math.floor(cell / 6) * 140 + 70 + (Math.random() - 0.5) * 24;
        const r = 26 + Math.random() * 24;
        g.fillStyle = ['#1f4e79', '#a83232', '#2e6b3a', '#333', '#8a5a00'][i % 5];
        g.beginPath();
        if (i % 3 === 2) g.rect(x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6);
        else g.ellipse(x, y, r, i % 3 ? r * 0.65 : r, i % 3 ? Math.random() * 3 : 0, 0, Math.PI * 2);
        g.fill();
        centres.push({ x, y });
    }
    return { images: [page], truth: { count: total, centres } };
}

const MIN_AREA = 0.0005;   // smaller blobs are specks (share of the image)
const WORK_SIZE = 1000;    // longest side used for finding objects

const median = (values) => values.sort((a, b) => a - b)[values.length >> 1];

/**
 * White where something differs from the background. The background is what can be
 * reached from the image edge without crossing a sharp edge, so soft shadows stay in it
 * and pale patches enclosed by an object stay in the object.
 * Also returns `colour`: pixels whose tint a shadow on the background cannot explain.
 */
function segment(rgb, keep) {
    const w = rgb.cols;
    const h = rgb.rows;
    const n = w * h;
    const gradient = keep(new cv.Mat());
    cv.morphologyEx(rgb, gradient, cv.MORPH_GRADIENT, keep(cv.Mat.ones(3, 3, cv.CV_8U)));
    const p = rgb.data;
    const edge = gradient.data;
    const strength = (i) => Math.max(edge[3 * i], edge[3 * i + 1], edge[3 * i + 2]);

    const border = [];
    for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
    for (let y = 1; y < h - 1; y++) border.push(y * w, y * w + w - 1);
    const bg = [0, 1, 2].map((c) => median(border.map((i) => p[3 * i + c])));
    const light = Math.max(1, (bg[0] + bg[1] + bg[2]) / 3);
    // A noisy or grainy background needs a higher bar for what counts as an edge.
    const sharp = Math.min(30, Math.max(12, 3 * median(border.map(strength))));

    const passable = new Uint8Array(n);
    const colour = keep(new cv.Mat(h, w, cv.CV_8U));
    const tinted = colour.data;
    for (let i = 0; i < n; i++) {
        const l = (p[3 * i] + p[3 * i + 1] + p[3 * i + 2]) / 3;
        const shade = Math.min(1.2, l / light);
        const tint = Math.max(...bg.map((v, c) => Math.abs(p[3 * i + c] - v * shade)));
        tinted[i] = tint >= 25 ? 255 : 0;   // strongly coloured: not a shadow
        passable[i] = tint < 18 && strength(i) < sharp && l > light * 0.3 && l < light + 40 ? 1 : 0;
    }

    const mask = keep(new cv.Mat(h, w, cv.CV_8U, new cv.Scalar(255)));
    const out = mask.data;
    const stack = [];
    const visit = (i) => { if (passable[i] && out[i]) { out[i] = 0; stack.push(i); } };
    // Start only where the edge looks like the background itself, not inside an object cut off there.
    border.filter((i) => bg.every((v, c) => Math.abs(p[3 * i + c] - v) < 30)).forEach(visit);
    while (stack.length) {
        const i = stack.pop();
        const x = i % w;
        if (x > 0) visit(i - 1);
        if (x < w - 1) visit(i + 1);
        if (i >= w) visit(i - w);
        if (i < n - w) visit(i + w);
    }
    cv.morphologyEx(mask, mask, cv.MORPH_OPEN, keep(cv.Mat.ones(5, 5, cv.CV_8U)));
    return { mask, colour, bg };
}

/** Outer contours of a mask that are at least `smallest` pixels, with their measurements. */
function blobs(mask, smallest, keep) {
    const contours = keep(new cv.MatVector());
    cv.findContours(mask, contours, keep(new cv.Mat()), cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
    const found = [];
    for (let i = 0; i < contours.size(); i++) {
        const contour = keep(contours.get(i));
        const area = cv.contourArea(contour);
        if (area < smallest) continue;
        const hull = keep(new cv.Mat());
        cv.convexHull(contour, hull);
        found.push({ contour, area, solidity: area / cv.contourArea(hull), box: cv.boundingRect(contour) });
    }
    return found;
}

/** A stripe across one object leaves two pieces that line up exactly: put those back together. */
function rejoin(pieces) {
    const lined = (a, b, p, size, q, other) => {
        const slack = 0.06 * Math.min(a[size], b[size]) + 2;
        const gap = Math.max(a[q], b[q]) - Math.min(a[q] + a[other], b[q] + b[other]);
        return Math.abs(a[p] - b[p]) <= slack && Math.abs(a[p] + a[size] - b[p] - b[size]) <= slack
            && gap <= 0.5 * Math.min(a[other], b[other]);
    };
    for (let i = 0; i < pieces.length; i++) {
        for (let j = i + 1; j < pieces.length; j++) {
            const a = pieces[i].box;
            const b = pieces[j].box;
            if (!lined(a, b, 'x', 'width', 'y', 'height') && !lined(a, b, 'y', 'height', 'x', 'width')) continue;
            const x = Math.min(a.x, b.x);
            const y = Math.min(a.y, b.y);
            const box = { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y };
            pieces[i] = { box, area: pieces[i].area + pieces[j].area, solidity: Math.min(pieces[i].solidity, pieces[j].solidity) };
            pieces.splice(j, 1);
            j = i;
        }
    }
    return pieces;
}

/**
 * A blob that is mostly coloured is a coloured object plus its darker grey shadow.
 * Cut the grey away, which can also separate neighbours that only the shadow joined.
 */
function trimShadow(blob, mask, colour, smallest, keep) {
    // A clean, convex outline has no shadow worth cutting, and it may hold real grey parts (metal).
    if (blob.solidity >= 0.95) return [blob];
    const { x, y, width, height } = blob.box;
    const filled = keep(cv.Mat.zeros(mask.rows, mask.cols, cv.CV_8U));
    const one = keep(new cv.MatVector());
    one.push_back(blob.contour);
    cv.drawContours(filled, one, 0, new cv.Scalar(255), -1);
    const part = keep(new cv.Mat());
    cv.bitwise_and(filled, colour, part);
    cv.morphologyEx(part, part, cv.MORPH_CLOSE, keep(cv.Mat.ones(7, 7, cv.CV_8U)));
    cv.morphologyEx(part, part, cv.MORPH_OPEN, keep(cv.Mat.ones(25, 25, cv.CV_8U)));
    const roi = keep(part.roi(new cv.Rect(x, y, width, height)));
    const pieces = blobs(roi, Math.max(smallest, blob.area * 0.01), keep);
    if (pieces.reduce((sum, piece) => sum + piece.area, 0) < blob.area * 0.75) return [blob];
    const joined = rejoin(pieces);
    return joined.map((piece) => ({ ...piece, split: joined.length > 1, box: { ...piece.box, x: piece.box.x + x, y: piece.box.y + y } }));
}

/**
 * Put pieces of one part back together: something in the middle of a bigger piece, or a
 * narrower cap centred over a rim that together make a round shape (a gear seen at an angle).
 */
function absorb(found) {
    const list = [...found].sort((a, b) => b.box.width * b.box.height - a.box.width * a.box.height);
    for (let i = 0; i < list.length; i++) {
        for (let j = list.length - 1; j > i; j--) {
            const outer = list[i].box;
            const inner = list[j].box;
            const x = Math.min(outer.x, inner.x);
            const y = Math.min(outer.y, inner.y);
            const whole = { x, y, width: Math.max(outer.x + outer.width, inner.x + inner.width) - x, height: Math.max(outer.y + outer.height, inner.y + inner.height) - y };
            const shared = Math.max(0, Math.min(outer.x + outer.width, inner.x + inner.width) - Math.max(outer.x, inner.x))
                * Math.max(0, Math.min(outer.y + outer.height, inner.y + inner.height) - Math.max(outer.y, inner.y))
                / (inner.width * inner.height);
            const dx = Math.abs(inner.x + inner.width / 2 - outer.x - outer.width / 2) / outer.width;
            const dy = Math.abs(inner.y + inner.height / 2 - outer.y - outer.height / 2) / outer.height;
            const inside = shared >= 0.8 && dx < 0.25 && dy < 0.25;
            const cap = shared >= 0.25 && dx < 0.1 && inner.width < 0.7 * outer.width
                && whole.width < 1.33 * whole.height && whole.height < 1.33 * whole.width;
            if (!inside && !cap) continue;
            list[i] = { ...list[i], box: whole };
            list.splice(j, 1);
        }
    }
    return list;
}

/**
 * A card, band or frame: a large, pale, flat rectangle holding several separate things.
 * Returns those things, found again with the panel as their background, or null.
 */
function insidePanel(blob, mask, rgb, page, smallest, keep) {
    const { x, y, width, height } = blob.box;
    const total = rgb.rows * rgb.cols;
    // Cards and bands are long strips or run across the picture; otherwise a pale rectangle is
    // more likely a thing itself (an appliance, a white box).
    if (width < rgb.cols * 0.75 && width < 3 * height) return null;
    if (width * height < total * 0.06 || blob.area < 0.92 * width * height) return null;
    const inset = Math.max(6, Math.round(Math.min(width, height) * 0.04));
    if (Math.min(width, height) <= 4 * inset) return null;
    const view = keep(rgb.roi(new cv.Rect(x + inset, y + inset, width - 2 * inset, height - 2 * inset)));
    // clone() of a region keeps the parent's row stride in this build, so copy it into a new Mat.
    const inner = keep(new cv.Mat());
    view.copyTo(inner);
    const p = inner.data;
    const samples = [];
    for (let i = 0; i < inner.rows * inner.cols; i += 7) samples.push(3 * i);
    const flat = [0, 1, 2].map((c) => median(samples.map((i) => p[i + c])));
    const share = samples.filter((i) => flat.every((v, c) => Math.abs(p[i + c] - v) < 14)).length / samples.length;
    // Coloured, solid things such as cartons also have flat faces with labels on them: leave those alone.
    const pale = flat.every((v, c) => Math.abs(v - page[c]) < 60)
        || (Math.min(...flat) > 150 && Math.max(...flat) - Math.min(...flat) < 20 && width * height > total * 0.25);
    if (share < 0.5 || !pale) return null;
    const looked = separate(inner, smallest, keep, false);
    const things = looked.objects.filter(({ box }) => {
        const atEdge = box.x <= 1 || box.y <= 1 || box.x + box.width >= inner.cols - 1 || box.y + box.height >= inner.rows - 1;
        return !(atEdge && Math.min(box.width, box.height) < 0.08 * Math.min(inner.rows, inner.cols));
    });
    if (things.length < 3) return null;
    // Show in the mask what was found inside, instead of one solid panel.
    keep(mask.roi(blob.box)).setTo(new cv.Scalar(0));
    looked.mask.copyTo(keep(mask.roi(new cv.Rect(x + inset, y + inset, width - 2 * inset, height - 2 * inset))));
    return things.map((thing) => ({ ...thing, fromPanel: true, box: { ...thing.box, x: thing.box.x + x + inset, y: thing.box.y + y + inset } }));
}

/** The objects in a prepared RGB picture. Panels are looked into once, not again inside. */
function separate(rgb, smallest, keep, panels = true) {
    const { mask, colour, bg } = segment(rgb, keep);
    const found = blobs(mask, smallest, keep).flatMap((blob) => (panels && insidePanel(blob, mask, rgb, bg, smallest, keep))
        || trimShadow(blob, mask, colour, smallest, keep));
    return { objects: absorb(found), mask };
}

/** Objects in the picture, or only in `area` of it, in the coordinates of the whole picture. */
function findObjects(image, area) {
    const from = area ? makeCanvas(area.width, area.height) : image;
    if (area) from.getContext('2d').drawImage(image, area.x, area.y, area.width, area.height, 0, 0, area.width, area.height);
    const left = area ? area.x : 0;
    const top = area ? area.y : 0;
    return withMats((keep) => {
        const source = keep(cv.imread(from));
        const rgb = keep(new cv.Mat());
        cv.cvtColor(source, rgb, cv.COLOR_RGBA2RGB);
        const scale = Math.min(1, WORK_SIZE / Math.max(rgb.cols, rgb.rows));
        if (scale < 1) cv.resize(rgb, rgb, new cv.Size(Math.round(rgb.cols * scale), Math.round(rgb.rows * scale)), 0, 0, cv.INTER_AREA);
        // Smooth grain and brush marks but keep outlines sharp.
        const smooth = keep(new cv.Mat());
        cv.bilateralFilter(rgb, smooth, 9, 30, 5);

        const total = smooth.rows * smooth.cols;
        const { objects: found, mask } = separate(smooth, total * MIN_AREA, keep);
        const objects = found.map(({ box, area: size, solidity, split, fromPanel }) => ({
            x: left + Math.round(box.x / scale),
            y: top + Math.round(box.y / scale),
            width: Math.round(box.width / scale),
            height: Math.round(box.height / scale),
            share: size / total,
            solidity,
            split,
            fromPanel,
            cut: box.x <= 1 || box.y <= 1 || box.x + box.width >= mask.cols - 1 || box.y + box.height >= mask.rows - 1
        }));
        objects.sort((a, b) => (a.y + a.height / 2) - (b.y + b.height / 2) || a.x - b.x);
        return { objects, mask: matToCanvas(mask) };
    });
}

/** Reasons not to trust the automatic boxes that are still shown. `number` gives a box its label. */
function doubts(boxes, number) {
    const list = [];
    const auto = boxes.filter((b) => !b.added);
    const name = (items) => (items.length > 6 ? `${items.length} boxes`
        : `${items.length > 1 ? 'Boxes' : 'Box'} ${items.map(number).join(', ')}`);
    const inPanel = auto.filter((b) => b.fromPanel);
    if (inPanel.length) list.push(`${name(inPanel)}: found inside a large pale rectangle, which was treated as background.`);
    const odd = auto.filter((b) => b.solidity < 0.92);
    if (odd.length) list.push(`${name(odd)}: irregular outline, may be several objects touching or overlapping.`);
    const split = auto.filter((b) => b.split);
    if (split.length) list.push(`${name(split)}: cut out of one joined shape by ignoring grey areas. Check that it is one object.`);
    const huge = auto.filter((b) => b.share > 0.25);
    if (huge.length) list.push(`${name(huge)}: covers a large part of the picture, may hold more than one object.`);
    // Long things that all look alike (pencils) are just long; an odd one out may be a row.
    const alike = (a, b) => Math.abs(a.width - b.width) <= 0.2 * a.width && Math.abs(a.height - b.height) <= 0.2 * a.height;
    const long = auto.filter((b) => Math.max(b.width, b.height) > 2.5 * Math.min(b.width, b.height)
        && auto.filter((other) => alike(b, other)).length < 4);
    if (long.length) list.push(`${name(long)}: long shape, may be several objects in a row.`);
    if (auto.length > 1) {
        const middle = median(auto.map((b) => b.share));
        if (Math.max(...auto.map((b) => b.share)) > middle * 6 || Math.min(...auto.map((b) => b.share)) < middle / 6) {
            list.push('Sizes are very uneven: some boxes may be fragments, or several objects together.');
        }
    }
    const overlap = (a, b) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x))
        * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
    const crossed = auto.filter((a) => auto.some((b) => a !== b
        && overlap(a, b) > 0.2 * Math.min(a.width * a.height, b.width * b.height)));
    if (crossed.length) list.push(`${name(crossed)}: boxes overlap or sit inside each other.`);
    const cut = auto.filter((b) => b.cut);
    if (cut.length) list.push(`${name(cut)}: reaches the edge of the picture or area.`);
    return list;
}

const plural = (count) => `${count} object${count === 1 ? '' : 's'}`;

const totalText = el('strong', { id: 'total' });
const breakdown = el('p', { id: 'breakdown' });
const reasons = el('ul', { id: 'reasons' });
const why = el('details', { id: 'why' }, el('summary', {}, 'Why check?'), reasons);
const undoButton = el('button', { type: 'button', id: 'undo' }, 'Undo');
const resetButton = el('button', { type: 'button', id: 'reset' }, 'Reset');
const drawButton = el('button', { type: 'button', id: 'draw' }, 'Draw a box');
const areaButton = el('button', { type: 'button', id: 'area' }, 'Count inside an area');
const wholeButton = el('button', { type: 'button', id: 'whole' }, 'Count the whole picture');
const hint = el('p', { className: 'hint' });
const panel = el('div', { className: 'reading count', hidden: true },
    totalText, breakdown, why, hint,
    el('div', { className: 'bar' }, areaButton, wholeButton),
    el('div', { className: 'bar' }, drawButton, undoButton, resetButton));
panel.setAttribute('aria-live', 'polite');

const HINTS = {
    tap: 'Tap a box to remove it, or tap empty space to add one. To draw one, drag with a mouse, or press "Draw a box" first.',
    draw: 'Drag across the picture to draw a box. Press "Draw a box" again to scroll over the picture.',
    area: 'Drag a rectangle around the part to count.'
};

/** Show the boxes on `canvas` and let a finger or mouse correct them. */
function editor(image, canvas, maskCanvas, data) {
    const g = canvas.getContext('2d');
    let automatic = [];
    let boxes = [];
    let history = [];
    let start = null;
    let area = null;
    let mode = 'tap';

    function setMode(next) {
        mode = next;
        start = null;
        hint.textContent = HINTS[mode];
        drawButton.setAttribute('aria-pressed', mode === 'draw');
        areaButton.setAttribute('aria-pressed', mode === 'area');
        // Outside these modes a finger swiping over the picture scrolls the page.
        canvas.classList.toggle('draw', mode !== 'tap');
    }

    /** Count the whole picture or one area of it; earlier corrections are dropped. */
    function count(next) {
        area = next;
        const found = findObjects(image, area);
        automatic = found.objects;
        boxes = automatic.slice();
        history = [];
        maskCanvas.width = found.mask.width;
        maskCanvas.height = found.mask.height;
        maskCanvas.getContext('2d').drawImage(found.mask, 0, 0);
        wholeButton.hidden = !area;
        data.area = area;
        setMode('tap');
        update();
    }

    function draw(preview) {
        g.drawImage(image, 0, 0);
        boxes.forEach((b, i) => drawBox(g, b, `${b.added ? '+' : ''}${i + 1}`, b.added ? '#1456c4' : '#e5004c'));
        if (area) {
            g.save();
            g.setLineDash([12, 8]);
            g.lineWidth = Math.max(2, canvas.width / 300);
            g.strokeStyle = '#17201c';
            g.strokeRect(area.x, area.y, area.width, area.height);
            g.restore();
        }
        if (preview) {
            g.lineWidth = Math.max(2, canvas.width / 300);
            g.strokeStyle = '#1456c4';
            g.strokeRect(preview.x, preview.y, preview.width, preview.height);
        }
    }

    function update() {
        draw();
        const added = boxes.filter((b) => b.added).length;
        const kept = boxes.length - added;
        const removed = automatic.length - kept;
        const notes = doubts(boxes, (b) => boxes.indexOf(b) + 1);
        if (!automatic.length) notes.push('Nothing was found automatically. The objects may be too close in colour to the background.');
        const edited = added + removed > 0;
        const doubtful = notes.length > 0;
        panel.classList.toggle('doubt', doubtful);
        totalText.textContent = doubtful ? `Check this count: ${plural(boxes.length)}` : `${plural(boxes.length)} ${edited ? 'in total' : 'found'}`;
        breakdown.textContent = `${area ? 'Inside the area only: ' : ''}${kept} automatic + ${added} added by you; ${removed} removed.`;
        why.hidden = !doubtful;
        reasons.replaceChildren(...notes.map((text) => el('li', {}, text)));
        undoButton.disabled = !history.length;
        resetButton.disabled = !history.length;
        Object.assign(data, { count: boxes.length, objects: boxes, auto: kept, added, removed, doubts: notes });
    }

    const change = (next) => {
        history.push(boxes);
        boxes = next;
        update();
    };
    undoButton.onclick = () => { if (history.length) { boxes = history.pop(); update(); } };
    resetButton.onclick = () => change(automatic.slice());
    drawButton.onclick = () => setMode(mode === 'draw' ? 'tap' : 'draw');
    areaButton.onclick = () => setMode(mode === 'area' ? 'tap' : 'area');
    wholeButton.onclick = () => count(null);

    const at = (event) => {
        const r = canvas.getBoundingClientRect();
        const unit = canvas.width / r.width;   // canvas pixels per screen pixel
        return { x: (event.clientX - r.left) * unit, y: (event.clientY - r.top) * canvas.height / r.height, unit, sx: event.clientX, sy: event.clientY };
    };
    const span = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) });
    const moved = (a, b) => Math.hypot(a.sx - b.sx, a.sy - b.sy) > 12;

    /** The box under a tap. Every box can be hit in at least a 44 by 44 screen-pixel area. */
    function hit(point) {
        const inside = (b, least) => Math.abs(point.x - b.x - b.width / 2) <= Math.max(b.width, least) / 2
            && Math.abs(point.y - b.y - b.height / 2) <= Math.max(b.height, least) / 2;
        const smallestFirst = (list) => list.sort((a, b) => a.width * a.height - b.width * b.height)[0];
        return smallestFirst(boxes.filter((b) => inside(b, 0))) || smallestFirst(boxes.filter((b) => inside(b, 44 * point.unit)));
    }

    /** A new box of a usual size, centred on the tap and kept inside the picture. */
    function boxAt(point) {
        // The lower middle size: one big merged blob should not set the size of new boxes.
        const usual = (key) => automatic.map((b) => b[key]).sort((a, b) => a - b)[(automatic.length - 1) >> 1] || 0;
        const width = Math.min(canvas.width, Math.max(44 * point.unit, usual('width')));
        const height = Math.min(canvas.height, Math.max(44 * point.unit, usual('height')));
        const clamp = (v, top) => Math.round(Math.max(0, Math.min(top, v)));
        return { x: clamp(point.x - width / 2, canvas.width - width), y: clamp(point.y - height / 2, canvas.height - height), width: Math.round(width), height: Math.round(height), added: true };
    }

    canvas.onpointerdown = (event) => {
        if (!event.isPrimary || event.button > 0) return;
        if (mode !== 'tap') canvas.setPointerCapture(event.pointerId);
        start = at(event);
    };
    // In tap mode only a mouse drags; a moving finger is scrolling.
    const drags = (event) => mode !== 'tap' || event.pointerType === 'mouse';
    canvas.onpointermove = (event) => {
        if (!start || !event.isPrimary || !drags(event)) return;
        const point = at(event);
        draw(moved(start, point) ? span(start, point) : null);
    };
    canvas.onpointercancel = () => { start = null; draw(); };
    canvas.onpointerup = (event) => {
        if (!start || !event.isPrimary) return;
        const end = at(event);
        const from = start;
        start = null;
        if (moved(from, end)) {
            if (!drags(event)) return;
            const r = span(from, end);
            const x = Math.round(Math.max(0, r.x));
            const y = Math.round(Math.max(0, r.y));
            const width = Math.round(Math.min(canvas.width, r.x + r.width)) - x;
            const height = Math.round(Math.min(canvas.height, r.y + r.height)) - y;
            // A thin stroke is not a box or an area; treat it as a slip.
            if (Math.min(width, height) < Math.max(20, 12 * end.unit)) return draw();
            if (mode === 'area') count({ x, y, width, height });
            else change([...boxes, { x, y, width, height, added: true }]);
        } else if (mode !== 'area') {
            const target = hit(end);
            change(target ? boxes.filter((b) => b !== target) : [...boxes, boxAt(end)]);
        }
    };
    count(null);
}

function countObjects([image]) {
    panel.hidden = true;
    const marked = copyCanvas(image);
    const mask = makeCanvas(1, 1);
    const data = {};
    editor(image, marked, mask, data);
    panel.hidden = false;
    return {
        summary: '',   // the panel above the picture shows the live total instead
        views: [{ title: 'Counted (tap to correct)', canvas: marked }, { title: 'Mask (differs from the background, before grey is cut off)', canvas: mask }],
        data
    };
}

lab({ samples: [{ label: 'Sample: random shapes', make: shapesSample }], run: countObjects });
$('#app').insertBefore(panel, $('#app .views'));
