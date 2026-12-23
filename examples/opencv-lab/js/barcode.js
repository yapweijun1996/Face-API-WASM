/* Test 27: read Code 128, EAN-13 and QR from the camera or a photo with ZXing (WASM). */
'use strict';

const FORMATS = { Code128: 'Code 128', EAN13: 'EAN-13', QRCode: 'QR code' };
// ZXing reads 1D codes only close to horizontal or vertical, so rotated copies are scanned too.
const ANGLES = [0, 30, -30, 60, -60];
// Kept modest: iOS Safari limits canvas size, and the rotated copies are larger than the image.
const PHOTO_SIDE = 2000;
const CONFIRM_MS = 2000; // the second identical camera read must follow within this time

const video = $('#video');
const overlay = $('#overlay');
const frame = makeCanvas(1, 1);
const rotated = makeCanvas(1, 1);
const codes = new Map(); // "format|text" -> { format, text, when, how }
let stream = null;
let generation = 0;
window.scanState = { ready: false, runs: 0 };

const say = (text, busy) => {
    $('#status').textContent = text;
    $('#status').className = busy ? 'busy' : '';
};

// Without locateFile the library downloads its .wasm from a public CDN.
const ready = ZXingWASM.prepareZXingModule({
    overrides: { locateFile: (path, prefix) => (path.endsWith('.wasm') ? './js/lib/zxing/zxing_reader.wasm' : prefix + path) },
    fireImmediately: true
});
ready.then(() => {
    window.scanState.ready = true;
    $('#start').disabled = $('#file').disabled = false;
    if (!stream) say('Ready. Start the camera or upload a photo.');
}).catch((error) => {
    console.error(error);
    say('Could not load the barcode reader. Reload to try again. This browser may be too old.');
});

/** Codes found in `source` (a canvas), with corner points in its coordinates. */
async function decode(source) {
    const W = source.width;
    const H = source.height;
    const merged = new Map();
    for (const degrees of ANGLES) {
        const a = degrees * Math.PI / 180;
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        let canvas = source;
        if (degrees) {
            canvas = rotated;
            rotated.width = Math.ceil(W * Math.abs(cos) + H * Math.abs(sin));
            rotated.height = Math.ceil(W * Math.abs(sin) + H * Math.abs(cos));
            const g = rotated.getContext('2d');
            g.fillStyle = '#fff';
            g.fillRect(0, 0, rotated.width, rotated.height);
            g.translate(rotated.width / 2, rotated.height / 2);
            g.rotate(a);
            g.drawImage(source, -W / 2, -H / 2);
        }
        const { width, height } = canvas;
        const data = canvas.getContext('2d').getImageData(0, 0, width, height);
        const found = await ZXingWASM.readBarcodes(data, { formats: Object.keys(FORMATS), tryHarder: true, maxNumberOfSymbols: 255 });
        const here = new Map();
        for (const result of found) {
            if (!result.isValid || !result.text) continue;
            const p = result.position;
            const points = [p.topLeft, p.topRight, p.bottomRight, p.bottomLeft].map((point) => {
                const x = point.x - width / 2;
                const y = point.y - height / 2;
                return { x: x * cos + y * sin + W / 2, y: -x * sin + y * cos + H / 2 };
            });
            const key = `${result.format}|${result.text}`;
            if (!here.has(key)) here.set(key, []);
            here.get(key).push({ key, format: result.format, text: result.text, points });
        }
        // One code is seen at several angles: keep the pass that saw most copies of it.
        for (const [key, list] of here) if (!merged.has(key) || merged.get(key).length < list.length) merged.set(key, list);
    }
    return [...merged.values()].flat();
}

function outline(canvas, found) {
    const g = canvas.getContext('2d');
    g.lineWidth = Math.max(3, canvas.width / 200);
    g.strokeStyle = '#00c853';
    for (const { points } of found) {
        g.beginPath();
        points.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
        g.closePath();
        g.stroke();
    }
}

function showCodes() {
    const expected = new Set($('#expected').value.split('\n').map((line) => line.trim()).filter(Boolean));
    $('#codes').replaceChildren(...[...codes.values()].reverse().map((code) => {
        const item = el('li', {}, el('strong', {}, code.text), el('span', {}, `${FORMATS[code.format] || code.format} · ${code.when} · ${code.how}`));
        if (expected.size) {
            const known = expected.has(code.text.trim());
            item.append(el('span', { className: known ? 'yes' : 'no' }, known ? 'in list' : 'NOT in list'));
            if (!known) item.className = 'missing';
        }
        return item;
    }));
    $('#empty').hidden = codes.size > 0;
    $('#clear').disabled = !codes.size;
}

function addCode({ key, format, text }, how) {
    codes.delete(key); // a repeat read moves to the top
    codes.set(key, { format, text, how, when: new Date().toLocaleTimeString() });
    showCodes();
}

function stopCamera(message) {
    generation += 1;
    if (stream) stream.getTracks().forEach((track) => track.stop());
    stream = window.scanState.stream = null;
    video.srcObject = null;
    $('#stage').hidden = true;
    $('#start').disabled = !window.scanState.ready;
    $('#stop').disabled = true;
    say(message || 'Camera is off.');
}

function cameraError(error) {
    if (error.name === 'NotAllowedError') return 'Camera permission was refused. Allow the camera for this site in your browser settings, then try again.';
    if (error.name === 'NotFoundError') return 'No camera was found on this device.';
    if (error.name === 'NotReadableError') return 'The camera could not start. Another app may be using it.';
    return 'The camera is not available in this browser. You can still upload a photo.';
}

/** `choice` is 'environment', 'user' or a device id. */
function openCamera(choice) {
    const which = ['environment', 'user'].includes(choice) ? { facingMode: { ideal: choice } } : { deviceId: { exact: choice } };
    return navigator.mediaDevices.getUserMedia({ audio: false, video: { ...which, width: { ideal: 1280 }, height: { ideal: 720 } } });
}

/** Browsers only name the cameras once access is allowed. */
async function listCameras(current) {
    if (!navigator.mediaDevices.enumerateDevices) return;
    const named = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput' && d.deviceId);
    if (!named.length) return;
    const select = $('#camera');
    select.replaceChildren(...named.map((d, i) => el('option', { value: d.deviceId }, d.label || `Camera ${i + 1}`)));
    if (named.some((d) => d.deviceId === current)) select.value = current;
}

async function startCamera() {
    stopCamera('Starting the camera. Allow access if asked.');
    const mine = generation;
    $('#start').disabled = true;
    $('#stop').disabled = false;
    $('#photo').hidden = true;
    try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('no camera API (needs https)');
        const choice = $('#camera').value;
        let media;
        try {
            media = await openCamera(choice); // first, while the tap still counts as a user gesture
        } catch (error) {
            if (error.name === 'NotAllowedError' || choice === 'environment') throw error;
            media = await openCamera('environment');
        }
        if (mine !== generation || document.hidden) {
            media.getTracks().forEach((track) => track.stop());
            if (mine === generation) stopCamera();
            return;
        }
        stream = window.scanState.stream = media;
        const track = media.getVideoTracks()[0];
        track.onended = () => { if (mine === generation) stopCamera('The camera was disconnected.'); };
        $('#stage').hidden = false;
        video.srcObject = media;
        await video.play();
        await listCameras(track.getSettings().deviceId);
        await ready;
        if (mine !== generation) return;
        say('Scanning. Hold the code steady inside the picture.');
        scan(mine, new Map(), new Set(), performance.now());
    } catch (error) {
        if (mine !== generation) return;
        console.warn(error);
        stopCamera(cameraError(error));
    }
}

/** `seen` remembers when each value was last read; `accepted` holds those listed this session. */
async function scan(mine, seen, accepted, since) {
    if (mine !== generation) return;
    try {
        if (video.videoWidth) {
            frame.width = video.videoWidth;
            frame.height = video.videoHeight;
            frame.getContext('2d').drawImage(video, 0, 0);
            const found = await decode(frame);
            if (mine !== generation) return;
            overlay.width = frame.width;
            overlay.height = frame.height;
            outline(overlay, found);
            const now = performance.now();
            for (const code of new Map(found.map((c) => [c.key, c])).values()) {
                if (!accepted.has(code.key) && now - seen.get(code.key) <= CONFIRM_MS) {
                    accepted.add(code.key);
                    addCode(code, `camera, ${((now - since) / 1000).toFixed(1)} s after start`);
                    say(`Read: ${code.text}`);
                    if (navigator.vibrate) navigator.vibrate(80);
                }
                seen.set(code.key, now);
            }
            window.scanState.runs += 1;
        }
    } catch (error) {
        console.error(error);
        stopCamera('Scanning failed. Start the camera again.');
        return;
    }
    setTimeout(() => scan(mine, seen, accepted, since), 80);
}

async function readPhoto(file) {
    stopCamera();
    say('Reading the photo...', true);
    try {
        const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
        const scale = Math.min(1, PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
        const photo = $('#photo');
        photo.width = Math.round(bitmap.width * scale);
        photo.height = Math.round(bitmap.height * scale);
        const g = photo.getContext('2d', { willReadFrequently: true });
        g.fillStyle = '#fff';
        g.fillRect(0, 0, photo.width, photo.height);
        g.drawImage(bitmap, 0, 0, photo.width, photo.height);
        bitmap.close();
        photo.hidden = false;
        // Let the browser paint the busy state before decoding blocks the page.
        await new Promise((resolve) => setTimeout(resolve, 30));
        const started = performance.now();
        const found = await decode(photo);
        const ms = Math.round(performance.now() - started);
        outline(photo, found);
        found.forEach((code) => addCode(code, `photo, ${ms} ms`));
        say(found.length ? `${found.length} code(s) read in ${ms} ms.` : `No code could be read (${ms} ms). Try a closer, sharper photo.`);
    } catch (error) {
        console.warn(error);
        say('Could not read this image. Try a JPG or PNG.');
    }
    window.scanState.runs += 1;
}

$('#start').onclick = startCamera;
$('#stop').onclick = () => stopCamera();
$('#camera').onchange = () => { if (stream) startCamera(); };
$('#file').onchange = () => {
    const file = $('#file').files[0];
    $('#file').value = '';
    if (file) readPhoto(file);
};
$('#clear').onclick = () => {
    codes.clear();
    showCodes();
    if (stream) startCamera(); // so the same code can be read again
};
$('#expected').oninput = showCodes;
document.addEventListener('visibilitychange', () => { if (document.hidden && stream) stopCamera('Camera stopped because the page was hidden.'); });
window.addEventListener('pagehide', () => { if (stream) stopCamera(); });
