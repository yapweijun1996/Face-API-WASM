/* Shared page logic: load OpenCV.js, take images, run a feature, show the result. */
'use strict';

const $ = (selector) => document.querySelector(selector);

function el(tag, props, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
}

function makeCanvas(width, height, color) {
    const canvas = el('canvas', { width, height });
    // Canvases are read back by cv.imread, so ask for a CPU-backed one up front.
    const g = canvas.getContext('2d', { willReadFrequently: true });
    if (color) {
        g.fillStyle = color;
        g.fillRect(0, 0, width, height);
    }
    return canvas;
}

function copyCanvas(source) {
    const canvas = makeCanvas(source.width, source.height);
    canvas.getContext('2d').drawImage(source, 0, 0);
    return canvas;
}

function matToCanvas(mat) {
    const canvas = makeCanvas(1, 1);
    cv.imshow(canvas, mat);
    return canvas;
}

/** Run `fn`; every Mat or vector passed through `keep` is deleted afterwards. */
function withMats(fn) {
    const kept = [];
    try {
        return fn((mat) => (kept.push(mat), mat));
    } finally {
        kept.forEach((mat) => mat.delete());
    }
}

/** Labelled box drawn on a 2d context, sized to the image. */
function drawBox(g, { x, y, width, height }, label, color = '#e5004c') {
    const line = Math.max(2, Math.round(g.canvas.width / 300));
    const size = Math.max(13, Math.round(g.canvas.width / 45));
    g.lineWidth = line;
    g.strokeStyle = color;
    g.strokeRect(x, y, width, height);
    if (label === undefined) return;
    g.font = `bold ${size}px sans-serif`;
    const textWidth = g.measureText(label).width + 8;
    const top = y - size - 4 < 0 ? y : y - size - 4;
    g.fillStyle = color;
    g.fillRect(x - line / 2, top, textWidth, size + 4);
    g.fillStyle = '#fff';
    g.fillText(label, x + 3, top + size);
}

async function loadOpenCv(url) {
    await new Promise((resolve, reject) => {
        const script = el('script', { src: url, onload: resolve });
        script.onerror = () => reject(new Error('download failed'));
        document.head.appendChild(script);
    });
    await openCvReady();
}

/** The script only starts the runtime; wait until it can be used. Works in a worker too. */
async function openCvReady() {
    if (self.cv instanceof Promise) self.cv = await self.cv;
    else if (!self.cv.Mat) await new Promise((resolve) => { self.cv.onRuntimeInitialized = resolve; });
}

/** Download a model file once and put it in OpenCV's in-memory file system. */
const modelFiles = {};
function modelFile(url) {
    const name = url.split('/').pop();
    modelFiles[name] = modelFiles[name] || fetch(url).then(async (response) => {
        if (!response.ok) throw new Error(`could not download ${name}`);
        cv.FS_createDataFile('/', name, new Uint8Array(await response.arrayBuffer()), true, false, false);
        return name;
    }).catch((error) => { delete modelFiles[name]; throw error; });
    return modelFiles[name];
}

/** OpenCV.js often throws a bare number (a C++ pointer); turn it into text. */
function errorText(error) {
    if (typeof error === 'number' && cv.exceptionFromPtr) return cv.exceptionFromPtr(error).msg;
    return String((error && error.message) || error);
}

async function readImage(file) {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    if (Math.min(width, height) < 8) {
        bitmap.close();
        // `plain` marks a message that is fit to show as it is.
        throw Object.assign(new Error('This image is too small or too thin. Use one at least 8 pixels on each side.'), { plain: true });
    }
    const canvas = makeCanvas(width, height, '#fff');
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return canvas;
}

/** Build the sliders and drop-downs. Returns their live values. */
function makeControls(list, host, onChange) {
    const params = {};
    const rows = list.map((control) => {
        let input;
        if (control.options) {
            input = el('select', { id: control.id }, ...control.options.map(([value, label]) => el('option', { value }, label)));
        } else {
            input = el('input', { id: control.id, type: 'range', min: control.min, max: control.max, step: control.step || 1 });
        }
        input.value = control.value !== undefined ? control.value : input.value;
        const output = el('output', {}, control.options ? '' : input.value);
        const row = el('label', { className: 'control' }, el('span', {}, `${control.label} `, output), input);
        const read = () => {
            params[control.id] = control.options ? input.value : Number(input.value);
            if (!control.options) output.textContent = input.value;
        };
        read();
        input.addEventListener('input', read);
        input.addEventListener('change', () => { read(); show(); onChange(control.id); });
        host.append(row);
        return { control, row };
    });
    const visible = (item) => !item.show || item.show.includes(params.demo);
    function show() { rows.forEach(({ control, row }) => { row.hidden = !visible(control); }); }
    show();
    return { params, visible };
}

/** Let a finger or mouse drag a box, paint, or tap on a result canvas (image coordinates). */
function addPointer(canvas, { onBox, onPaint, onTap }) {
    canvas.classList.add('draw');
    let start = null;
    let clean = null;
    let path = [];
    const at = (event) => {
        const r = canvas.getBoundingClientRect();
        return { x: (event.clientX - r.left) * canvas.width / r.width, y: (event.clientY - r.top) * canvas.height / r.height };
    };
    const g = canvas.getContext('2d');
    const box = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) });
    canvas.onpointerdown = (event) => {
        canvas.setPointerCapture(event.pointerId);
        start = at(event);
        path = [start];
        clean = g.getImageData(0, 0, canvas.width, canvas.height);
    };
    canvas.onpointermove = (event) => {
        if (!start) return;
        const point = at(event);
        g.strokeStyle = '#e5004c';
        g.lineCap = 'round';
        if (onPaint) {
            g.lineWidth = Math.max(8, canvas.width / 50);
            g.beginPath();
            g.moveTo(path[path.length - 1].x, path[path.length - 1].y);
            g.lineTo(point.x, point.y);
            g.stroke();
            path.push(point);
        } else if (onBox) {
            const r = box(start, point);
            g.putImageData(clean, 0, 0);
            g.lineWidth = Math.max(2, canvas.width / 250);
            g.strokeRect(r.x, r.y, r.width, r.height);
        }
    };
    canvas.onpointerup = (event) => {
        if (!start) return;
        const end = at(event);
        const r = box(start, end);
        start = null;
        if (onPaint) onPaint(path, Math.max(8, canvas.width / 50));
        else if (onBox && r.width > 8 && r.height > 8) onBox(r);
        else if (onTap) onTap(end);
    };
}

/**
 * config.inputs   upload buttons, one per image: 'Label' or { label, show: [demo] }
 * config.controls [{ id, label, options | min, max, step, value, show: [demo] }]
 * config.samples  [{ label, show, make: (params) => ({ images, truth }) }]
 * config.run      (images, params, memory) => { summary, details, views: [{ title, canvas, onBox... }], crops, data }
 */
function lab(config) {
    const state = window.labState = { ready: false, runs: 0 };
    const inputs = (config.inputs || ['Upload image']).map((i) => (typeof i === 'string' ? { label: i } : i));
    let slots = [];
    let sample = null;
    let memory = {};
    let busy = false;
    let again = false;

    const status = el('p', { id: 'status', className: 'busy' }, 'Loading OpenCV.js (about 11 MB)...');
    status.setAttribute('role', 'status');
    const reading = el('div', { className: 'reading', hidden: true });
    const views = el('div', { className: 'views' });
    const crops = el('div', { className: 'crops' });
    const bar = el('div', { className: 'bar' });
    const panel = el('div', { className: 'controls' });
    const controls = makeControls(config.controls || [], panel, (id) => {
        if (!state.ready) return;
        layout();
        if (id === 'demo') {
            memory = {};
            if (sample) return useSample(sample.item.show && !sample.item.show.includes(controls.params.demo) ? null : sample.item);
            views.replaceChildren();
            crops.replaceChildren();
            reading.hidden = true;
        }
        if (slots.length) process();
    });

    const setImages = (images, truth) => {
        slots = images;
        memory = {};
        state.truth = truth;
    };
    function useSample(item) {
        const chosen = item || config.samples.find((s) => !s.show || s.show.includes(controls.params.demo));
        const { images, truth } = chosen.make(controls.params);
        sample = { item: chosen };
        setImages(images, truth);
        return process();
    }

    const buttons = config.samples.map((item) => {
        const button = el('button', { type: 'button', disabled: true, onclick: () => useSample(item) }, item.label);
        bar.append(button);
        return { item, node: button };
    });
    const pickers = inputs.map((item, index) => {
        const input = el('input', { type: 'file', accept: 'image/*', disabled: true, id: `file${index}` });
        input.onchange = async () => {
            const file = input.files[0];
            if (!file) return;
            try {
                const image = await readImage(file);
                const images = sample ? [] : slots.slice();
                sample = null;
                images[index] = image;
                setImages(images);
                await process();
            } catch (error) {
                console.warn(error);
                status.textContent = error.plain ? error.message : 'Could not read this image. Try a JPG or PNG.';
            }
            input.value = '';
        };
        const node = el('label', { className: 'pick' }, item.label, input);
        bar.append(node);
        return { item, node };
    });
    const layout = () => [...buttons, ...pickers].forEach(({ item, node }) => { node.hidden = !controls.visible(item); });
    layout();
    $('#app').append(panel, bar, status, reading, views, crops);

    async function process() {
        if (busy) { again = true; return; }
        busy = true;
        state.result = undefined;
        const missing = inputs.findIndex((item, i) => controls.visible(item) && !slots[i]);
        if (missing >= 0) {
            views.replaceChildren();
            crops.replaceChildren();
            reading.hidden = true;
            status.textContent = `Now choose: ${inputs[missing].label.toLowerCase()}.`;
            busy = false;
            return;
        }
        status.className = 'busy';
        status.textContent = 'Processing...';
        // Let the browser paint the busy state before the main thread is blocked.
        await new Promise((resolve) => setTimeout(resolve, 30));
        const started = performance.now();
        try {
            const result = await config.run(slots, controls.params, memory, () => process());
            state.ms = performance.now() - started;
            state.result = result;
            status.textContent = `Done in ${Math.round(state.ms)} ms`;
            reading.replaceChildren(el('strong', {}, result.summary));
            if (result.details && result.details.length) {
                reading.append(el('ul', {}, ...result.details.map((text) => el('li', {}, text))));
            }
            reading.hidden = !result.summary;
            views.className = result.views.length === 1 ? 'views one' : 'views';
            views.replaceChildren(...result.views.map((v) => {
                if (v.onBox || v.onPaint || v.onTap) addPointer(v.canvas, v);
                return el('figure', {}, el('figcaption', {}, v.title), v.canvas);
            }));
            crops.replaceChildren(...(result.crops || []).map((canvas, i) => el('figure', {}, el('figcaption', {}, `${i + 1}`), canvas)));
        } catch (error) {
            const text = errorText(error);
            console.error(text);
            views.replaceChildren();
            crops.replaceChildren();
            reading.hidden = true;
            state.error = text;
            status.textContent = `This did not work in this build or for this image: ${text.slice(0, 200)}`;
        }
        status.className = '';
        state.runs += 1;
        busy = false;
        if (again) { again = false; process(); }
    }

    loadOpenCv('./js/lib/opencv.js').then(() => {
        state.ready = true;
        status.className = '';
        status.textContent = config.samples.length ? 'Ready. Try a sample or upload your own.' : 'Ready. Upload your own.';
        document.querySelectorAll('#app button, #app input').forEach((node) => { node.disabled = false; });
    }).catch((error) => {
        console.error(error);
        status.className = '';
        status.textContent = 'Could not load OpenCV.js. Reload to try again.';
    });
}
