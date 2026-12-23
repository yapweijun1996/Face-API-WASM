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
    return { mask, colour };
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

function findObjects(image) {
    return withMats((keep) => {
        const source = keep(cv.imread(image));
        const rgb = keep(new cv.Mat());
        cv.cvtColor(source, rgb, cv.COLOR_RGBA2RGB);
        const scale = Math.min(1, WORK_SIZE / Math.max(rgb.cols, rgb.rows));
        if (scale < 1) cv.resize(rgb, rgb, new cv.Size(Math.round(rgb.cols * scale), Math.round(rgb.rows * scale)), 0, 0, cv.INTER_AREA);
        cv.GaussianBlur(rgb, rgb, new cv.Size(3, 3), 0);

        const { mask, colour } = segment(rgb, keep);
        const total = mask.rows * mask.cols;
        const smallest = total * MIN_AREA;
        const objects = blobs(mask, smallest, keep)
            .flatMap((blob) => trimShadow(blob, mask, colour, smallest, keep))
            .map(({ box, area, solidity, split }) => ({
                x: Math.round(box.x / scale),
                y: Math.round(box.y / scale),
                width: Math.round(box.width / scale),
                height: Math.round(box.height / scale),
                share: area / total,
                solidity,
                split,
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
    if (cut.length) list.push(`${name(cut)}: reaches the edge of the picture.`);
    return list;
}

const plural = (count) => `${count} object${count === 1 ? '' : 's'}`;

const totalText = el('strong', { id: 'total' });
const breakdown = el('p', { id: 'breakdown' });
const reasons = el('ul', { id: 'reasons' });
const why = el('details', { id: 'why' }, el('summary', {}, 'Why check?'), reasons);
const undoButton = el('button', { type: 'button', id: 'undo' }, 'Undo');
const resetButton = el('button', { type: 'button', id: 'reset' }, 'Reset');
const panel = el('div', { className: 'reading count', hidden: true },
    totalText, breakdown, why,
    el('p', { className: 'hint' }, 'Tap a box to remove it. Tap or drag on empty space to add one.'),
    el('div', { className: 'bar' }, undoButton, resetButton));
panel.setAttribute('aria-live', 'polite');

/** Show the boxes on `canvas` and let a finger or mouse correct them. */
function editor(image, canvas, found, data) {
    const g = canvas.getContext('2d');
    const automatic = found.map((o) => ({ ...o }));
    let boxes = automatic.slice();
    let history = [];
    let start = null;

    function draw(preview) {
        g.drawImage(image, 0, 0);
        boxes.forEach((b, i) => drawBox(g, b, `${b.added ? '+' : ''}${i + 1}`, b.added ? '#1456c4' : '#e5004c'));
        if (preview) {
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
        breakdown.textContent = `${kept} automatic + ${added} added by you; ${removed} removed.`;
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

    canvas.classList.add('draw');
    canvas.onpointerdown = (event) => {
        if (!event.isPrimary || event.button > 0) return;
        canvas.setPointerCapture(event.pointerId);
        start = at(event);
    };
    canvas.onpointermove = (event) => {
        if (!start || !event.isPrimary) return;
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
            const r = span(from, end);
            const x = Math.max(0, r.x);
            const y = Math.max(0, r.y);
            const width = Math.min(canvas.width, r.x + r.width) - x;
            const height = Math.min(canvas.height, r.y + r.height) - y;
            // A thin stroke is not a box; treat it as a slip.
            if (Math.min(width, height) < 12 * end.unit) return draw();
            change([...boxes, { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height), added: true }]);
        } else {
            const target = hit(end);
            change(target ? boxes.filter((b) => b !== target) : [...boxes, boxAt(end)]);
        }
    };
    update();
}

function countObjects([image]) {
    panel.hidden = true;
    const { objects, mask } = findObjects(image);
    const marked = copyCanvas(image);
    const data = {};
    editor(image, marked, objects, data);
    panel.hidden = false;
    return {
        summary: '',   // the panel above the picture shows the live total instead
        views: [{ title: 'Counted (tap to correct)', canvas: marked }, { title: 'Mask (differs from the background, before grey is cut off)', canvas: mask }],
        data
    };
}

lab({ samples: [{ label: 'Sample: random shapes', make: shapesSample }], run: countObjects });
$('#app').insertBefore(panel, $('#app .views'));
