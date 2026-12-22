'use strict';

const $ = (id) => document.getElementById(id);

async function loadOpenCv() {
    const started = performance.now();
    await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = '../js/lib/opencv.js';
        script.onload = resolve;
        script.onerror = () => reject(new Error('download failed'));
        document.head.appendChild(script);
    });
    if (window.cv instanceof Promise) window.cv = await window.cv;
    else if (!window.cv.Mat) await new Promise((resolve) => { window.cv.onRuntimeInitialized = resolve; });
    return performance.now() - started;
}

function run(source) {
    const before = $('before');
    const after = $('after');
    before.width = source.width;
    before.height = source.height;
    const g = before.getContext('2d');
    g.drawImage(source, 0, 0);
    $('views').hidden = false;

    const started = performance.now();
    const corners = findPaper(source);
    if (corners) flatten(source, corners, after);
    const ms = performance.now() - started;

    after.parentElement.hidden = !corners;
    if (corners) {
        g.strokeStyle = '#00d084';
        g.lineWidth = Math.max(4, source.width / 160);
        g.beginPath();
        corners.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
        g.closePath();
        g.stroke();
    }
    $('status').textContent = corners
        ? `Done in ${Math.round(ms)} ms`
        : 'No page found. Use a darker table and keep all four corners in the photo.';
    return { corners, ms };
}

$('file').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    try {
        const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
        const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
        const photo = document.createElement('canvas');
        photo.width = Math.round(bitmap.width * scale);
        photo.height = Math.round(bitmap.height * scale);
        photo.getContext('2d').drawImage(bitmap, 0, 0, photo.width, photo.height);
        bitmap.close();
        run(photo);
    } catch (error) {
        console.error(error);
        $('status').textContent = 'Could not read this image.';
    }
    event.target.value = '';
});

document.querySelector('.bar').addEventListener('click', (event) => {
    const name = event.target.dataset && event.target.dataset.case;
    if (name) run(samplePhoto(name).photo);
});

loadOpenCv().then((ms) => {
    window.loadMs = ms;
    $('status').textContent = `OpenCV ready (loaded in ${(ms / 1000).toFixed(1)} s)`;
    document.querySelectorAll('button, input').forEach((el) => { el.disabled = false; });
}).catch((error) => {
    console.error(error);
    $('status').textContent = 'Could not load OpenCV.js.';
});
