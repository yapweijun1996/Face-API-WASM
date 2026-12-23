'use strict';

// L2 distance between normalised features. 1.03 is the app's "same person" line;
// 1.128 is the threshold OpenCV publishes for SFace.
const SAME = 1.03;
const MAYBE = 1.128;

// YuNet runs out of memory in this build on very large images.
const MAX_SIDE = 1024;
const CAMERA_SIDE = 640; // smaller camera frames are quicker to check

function fit(image) {
    const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
    if (scale === 1) return image;
    const canvas = makeCanvas(Math.round(image.width * scale), Math.round(image.height * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
}

const pixels = (canvas) => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);

/* ---- Recognition in a worker, so the page does not freeze ---- */

const WORKER_WAIT = 180000; // the first answer includes downloading OpenCV.js and the models
let worker = null;
let workerBroken = false;
let queue = Promise.resolve(); // one request at a time

/** A worker that answers one request at a time. Errors that mean "unusable" carry `broken`. */
function createWorker() {
    const thread = new Worker('./js/face-worker.js');
    let pending = null;
    let dead = null;
    const finish = (error, faces) => {
        if (!pending) return;
        const { resolve, reject, timeout } = pending;
        pending = null;
        clearTimeout(timeout);
        if (error) reject(error);
        else resolve(faces);
    };
    const fail = (message) => {
        dead = Object.assign(new Error(message), { broken: true });
        thread.terminate();
        finish(dead);
    };
    thread.onerror = (event) => { event.preventDefault(); fail(event.message || 'the worker could not load'); };
    thread.onmessage = ({ data }) => {
        if (data.failed) fail(data.failed);
        else finish(data.error && new Error(data.error), data.faces);
    };
    return {
        ask: (images) => new Promise((resolve, reject) => {
            if (dead) return reject(dead);
            pending = { resolve, reject, timeout: setTimeout(() => fail('the worker did not answer'), WORKER_WAIT) };
            thread.postMessage({ images });
        }),
        close: () => thread.terminate()
    };
}

/**
 * Faces from the worker, or from the page if a worker cannot be used. Both modes come here, so the
 * models are loaded only once; the worker is kept for the life of the page.
 */
function analyse(canvases) {
    const answer = queue.then(async () => {
        if (!workerBroken) {
            try {
                if (!worker) {
                    try { worker = createWorker(); } catch (error) { throw Object.assign(error, { broken: true }); }
                }
                return await worker.ask(canvases.map(pixels));
            } catch (error) {
                if (!error.broken) throw error;
                console.warn(`Face worker: ${error.message}`);
                workerBroken = true;
                worker = null;
                $('#slow').textContent = 'The background worker is not available, so the check runs on the page and may feel slow. Smooth is off.';
                // The page is busy between frames, so a moving picture would only stutter.
                Object.assign($('#smooth'), { checked: false, disabled: true });
            }
        }
        return describeAll(canvases.map(pixels), await loadNets());
    });
    queue = answer.catch(() => {});
    return answer;
}

/* ---- The four steps ---- */

function placeholder(canvas, width, height, text) {
    Object.assign(canvas, { width, height });
    const g = canvas.getContext('2d');
    g.fillStyle = '#e4e8e5';
    g.fillRect(0, 0, width, height);
    g.fillStyle = '#56615c';
    g.font = `${Math.round(width / 12)}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.fillText(text, width / 2, height / 2);
}

function drawImageOn(canvas, image, mirror, width = image.width, height = image.height) {
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    const g = canvas.getContext('2d');
    if (mirror) g.setTransform(-1, 0, 0, 1, width, 0);
    g.drawImage(image, 0, 0, width, height);
    g.setTransform(1, 0, 0, 1, 0, 0);
    return g;
}

/** Box and points moved to match a mirrored picture, so the numbers stay readable. */
const mirrored = ({ box, points }, width) => ({
    box: { ...box, x: width - box.x - box.width },
    points: points.map(([x, y]) => [width - x, y])
});

function drawPoints(g, { box, points }) {
    const radius = Math.max(5, box.width / 18);
    g.font = `bold ${Math.round(radius * 1.5)}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    points.forEach(([x, y], i) => {
        g.fillStyle = '#e5004c';
        g.beginPath();
        g.arc(x, y, radius, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#fff';
        g.fillText(i + 1, x, y);
    });
    g.textAlign = 'start';
    g.textBaseline = 'alphabetic';
}

/** 128 numbers as 16 x 8 coloured squares; a value of `full` or more gets the full colour. */
function paint(canvas, values, full, colour) {
    Object.assign(canvas, { width: 16, height: 8 });
    const g = canvas.getContext('2d');
    values.forEach((value, i) => {
        const strength = Math.min(1, Math.abs(value) / full);
        g.fillStyle = `rgb(${colour(value).map((c) => Math.round(255 + (c - 255) * strength))})`;
        g.fillRect(i % 16, Math.floor(i / 16), 1, 1);
    });
}

const signed = (value) => [value < 0 ? '−' : '', Math.abs(value).toFixed(3)].join('');

/** A picture with the box and points of `face` on it. */
function showPicture(canvas, image, face, mirror, width = image.width, height = image.height) {
    const g = drawImageOn(canvas, image, mirror, width, height);
    if (!face) return;
    const marks = mirror ? mirrored(face, width) : face;
    drawBox(g, marks.box);
    drawPoints(g, marks);
}

/** Steps 1 to 3 for one side (0 reference, 1 second photo or camera). */
function showSide(i, image, face, note = 'No face found') {
    if (image) showPicture($(`#face${i}`), image, face, false);
    else placeholder($(`#face${i}`), 320, 240, note);
    showNumbers(i, face);
}

/** Steps 2 and 3. */
function showNumbers(i, face) {
    if (face) {
        const { data, width, height } = face.crop;
        Object.assign($(`#crop${i}`), { width, height }).getContext('2d').putImageData(new ImageData(data, width, height), 0, 0);
    }
    else placeholder($(`#crop${i}`), CROP, CROP, 'no face');
    paint($(`#grid${i}`), face ? face.feature : Array(128).fill(0), 0.25, (v) => (v < 0 ? [30, 80, 190] : [200, 30, 60]));
    $(`#values${i}`).textContent = face ? `First 6: ${face.feature.slice(0, 6).map(signed).join(', ')} ...` : 'No numbers yet.';
    $(`#all${i}`).textContent = face ? face.feature.map(signed).join('  ') : '';
}

/** Step 4. Returns null until there are two faces. */
function showCompare(first, second) {
    const ready = Boolean(first && second);
    $('#compare').hidden = !ready;
    $('#waiting').hidden = ready;
    if (!ready) return null;
    const gaps = first.feature.map((v, i) => (v - second.feature[i]) ** 2);
    const sum = gaps.reduce((s, v) => s + v, 0);
    const distance = Math.sqrt(sum);
    const verdict = distance <= SAME ? 'Probably the same person' : distance <= MAYBE ? 'Not sure' : 'Probably different people';
    paint($('#gaps'), gaps, 0.04, () => [120, 50, 0]);
    const terms = [0, 1, 2].map((i) => `(${signed(first.feature[i])} − ${second.feature[i] < 0 ? `(${signed(second.feature[i])})` : signed(second.feature[i])})²`);
    $('#sum').textContent = `${terms.join(' + ')} + ... 125 more = ${sum.toFixed(3)}`;
    $('#root').textContent = `√${sum.toFixed(3)} = ${distance.toFixed(3)}`;
    $('#marker').style.left = `${distance * 50}%`;
    $('#verdict4').textContent = `${distance.toFixed(3)}: ${verdict}.`;
    return { distance, verdict };
}

/* ---- Camera ---- */

const video = el('video', { muted: true, playsInline: true });
const frame = makeCanvas(1, 1);
let reference = null;
let stream = null;
let timer = 0;
let generation = 0;
let referenceChanges = 0;
let lastGood = ''; // the last camera that started

const isCamera = () => $('#demo').value === 'camera';

/* Smooth: the video is drawn every screen refresh and the box is estimated between checks.
   Display only; the comparison always uses the raw detection. */
const smoother = Kalman.createFaceSmoother();
let detection = null; // the last raw one, with the time of its frame
const isSmooth = () => $('#smooth').checked;
const seconds = () => performance.now() / 1000;

function frameSize() {
    const scale = Math.min(1, CAMERA_SIDE / Math.max(video.videoWidth, video.videoHeight));
    return [Math.round(video.videoWidth * scale), Math.round(video.videoHeight * scale)];
}

/** Forget the movement so far, keeping the box where the last detection put it. */
function resetSmoother() {
    smoother.reset();
    if (detection) smoother.update(detection.face, detection.time);
}

function animate(mine) {
    if (mine !== generation) return;
    if (isSmooth() && video.videoWidth) {
        showPicture($('#face1'), video, smoother.predict(seconds()), $('#mirror').checked, ...frameSize());
    }
    requestAnimationFrame(() => animate(mine));
}

function say(verdict, detail = '') {
    // Only touch the headline when it changes, so screen readers are not flooded.
    if ($('#verdict').textContent !== verdict) $('#verdict').textContent = verdict;
    $('#distance').textContent = detail;
}

/** Turn the camera off (or cancel a pending start) and clear the live results. */
function stopCamera(message) {
    generation += 1;
    clearTimeout(timer);
    if (stream) stream.getTracks().forEach((track) => track.stop());
    stream = null;
    video.srcObject = null;
    detection = null;
    smoother.reset();
    $('#note').textContent = '';
    $('#start').disabled = !reference;
    $('#stop').disabled = true;
    if (!isCamera()) return;
    showSide(1, null, null, 'Camera is off');
    showCompare(reference, null);
    say(message || (reference ? 'Camera is off. Press Start camera.' : 'Choose a reference photo first.'));
}

function cameraError(error) {
    if (error.name === 'NotAllowedError') return 'Camera permission was refused. Allow the camera for this site in your browser settings, then try again.';
    if (error.name === 'NotFoundError') return 'No camera was found on this device.';
    if (error.name === 'NotReadableError') return 'The camera could not start. Another app may be using it.';
    return 'The camera is not available in this browser.';
}

/** Fill the camera list. Browsers only name the cameras once access is allowed. */
async function listCameras() {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    const all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
    const named = all.filter((d) => d.deviceId);
    const select = $('#camera');
    const wanted = select.value;
    select.replaceChildren(...(named.length
        ? named.map((d, i) => el('option', { value: d.deviceId }, d.label || `Camera ${i + 1}`))
        : [el('option', { value: 'user' }, 'Front camera'), el('option', { value: 'environment' }, 'Back camera')]));
    if ([...select.options].some((o) => o.value === wanted)) select.value = wanted;
    select.disabled = !all.length || named.length === 1; // nothing to choose
}

/** `choice` is 'user', 'environment', a device id, or '' for any camera. */
function openWith(choice) {
    const which = !choice ? {} : ['user', 'environment'].includes(choice) ? { facingMode: choice } : { deviceId: { exact: choice } };
    return navigator.mediaDevices.getUserMedia({ video: { ...which, width: { ideal: CAMERA_SIDE } }, audio: false });
}

/** The chosen camera, else the last one that worked, else any camera. */
async function openCamera(chosen) {
    let failure;
    for (const choice of new Set([chosen, lastGood, ''])) {
        try {
            return { media: await openWith(choice), fallback: Boolean(failure) };
        } catch (error) {
            if (error.name === 'NotAllowedError') throw error;
            console.warn(error);
            failure = failure || error;
        }
    }
    throw failure;
}

async function startCamera() {
    stopCamera('Starting the camera. Allow access if asked.');
    const mine = generation;
    $('#start').disabled = true;
    $('#stop').disabled = false;
    try {
        const { media, fallback } = await openCamera($('#camera').value);
        if (mine !== generation || document.hidden) {
            media.getTracks().forEach((track) => track.stop());
            if (mine === generation) stopCamera();
            return;
        }
        stream = window.labState.stream = media;
        lastGood = media.getVideoTracks()[0].getSettings().deviceId || '';
        media.getVideoTracks()[0].onended = () => { if (mine === generation) stopCamera('The camera was disconnected.'); };
        video.srcObject = media;
        await video.play();
        await listCameras();
        if (mine !== generation) return;
        if ([...$('#camera').options].some((o) => o.value === lastGood)) $('#camera').value = lastGood;
        if (fallback) $('#note').textContent = 'The chosen camera could not start, so another one is being used.';
        say('Starting...');
        if ($('#live').getBoundingClientRect().top > 0) $('#live').scrollIntoView({ block: 'start' });
        tick(mine);
        animate(mine);
    } catch (error) {
        if (mine !== generation) return;
        console.warn(error);
        stopCamera(cameraError(error));
    }
}

async function tick(mine) {
    await queue; // a frame from before a restart may still be in the worker
    if (mine !== generation) return;
    try {
        if (video.videoWidth) {
            [frame.width, frame.height] = frameSize();
            frame.getContext('2d').drawImage(video, 0, 0, frame.width, frame.height);
            const time = seconds();
            const [face] = await analyse([frame]);
            if (mine !== generation) return; // stopped or changed while this frame was checked
            detection = face ? { face, time } : null;
            if (face) smoother.update(face, time);
            else smoother.reset();
            // Only the picture on screen is mirrored; `face` came from the camera frame as it is.
            if (!isSmooth()) showPicture($('#face1'), frame, face, $('#mirror').checked);
            showNumbers(1, face);
            const result = showCompare(reference, face);
            if (result) say(result.verdict, `Distance ${result.distance.toFixed(3)} (same: up to ${SAME})`);
            else say('No face in the camera view.');
            window.labState.live = result;
        }
    } catch (error) {
        if (mine !== generation) return;
        console.error(errorText(error));
        stopCamera('The camera check stopped because of an error. Try again.');
        return;
    }
    // On the page a longer pause keeps the Stop button responsive.
    timer = setTimeout(() => tick(mine), workerBroken ? 100 : 30);
}

/* ---- Page ---- */

async function faceMatch(originals, params) {
    const camera = params.demo === 'camera';
    reference = null;
    stopCamera('Reading the reference photo...');
    const images = originals.slice(0, camera ? 1 : 2).map(fit);
    const asked = referenceChanges;
    const faces = await analyse(images);
    // The mode or reference changed while waiting; lab() runs this again for the new choice.
    if (camera !== isCamera() || asked !== referenceChanges) return { summary: '', views: [], data: {} };
    document.querySelectorAll('.second').forEach((node) => { node.textContent = camera ? 'Camera' : 'Second photo'; });
    $('#steps').hidden = false;
    showSide(0, images[0], faces[0]);
    if (camera) {
        reference = faces[0];
        stopCamera(reference ? '' : 'No face found in the reference photo. Choose another one.');
        return { summary: '', views: [], data: {} };
    }
    showSide(1, images[1], faces[1]);
    const result = showCompare(faces[0], faces[1]);
    const missing = faces[0] ? 'second' : 'reference';
    return {
        summary: result ? `${result.verdict}.` : `No face found in the ${missing} photo.`,
        details: result ? [`Distance ${result.distance.toFixed(3)} (lower is more alike). The four steps below show where it comes from.`] : [],
        views: [],
        data: result || {}
    };
}

lab({
    inputs: ['Upload reference photo', { label: 'Upload second photo', show: ['photos'] }],
    controls: [{ id: 'demo', label: 'Compare reference with', options: [['photos', 'Another photo'], ['camera', 'Live camera']], value: 'photos' }],
    samples: [],
    run: faceMatch
});

$('#start').onclick = startCamera;
$('#stop').onclick = () => stopCamera('Stopped. The camera is off.');
// Switching while running (or starting) restarts with the new camera; otherwise Start uses it.
$('#camera').onchange = () => { if (!$('#stop').disabled) startCamera(); };
$('#mirror').onchange = resetSmoother;
$('#smooth').onchange = resetSmoother;
navigator.mediaDevices?.addEventListener('devicechange', listCameras);
listCameras();
$('#demo').addEventListener('change', () => {
    $('#steps').hidden = true;
    $('#live').hidden = !isCamera();
    $('#steps').classList.toggle('camera', isCamera());
    stopCamera();
});
$('#file0').addEventListener('change', () => {
    referenceChanges += 1;
    stopCamera();
});
addEventListener('pagehide', () => stopCamera());
document.addEventListener('visibilitychange', () => {
    if (document.hidden && stream) stopCamera('Camera stopped because the page was hidden.');
});
$('#scale').style.background = `linear-gradient(to right, #9fd3bb ${SAME * 50}%, #f2cf6b ${SAME * 50}% ${MAYBE * 50}%, #efb0b0 ${MAYBE * 50}%)`;
