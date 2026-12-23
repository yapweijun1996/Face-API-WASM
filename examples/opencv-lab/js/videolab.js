/* Frame loop for camera, video file or a generated moving sample. */
'use strict';

/** Frame `t` of the made-up clip: a textured wall, a red ball and a passing blue block. */
function sampleFrame(canvas, t) {
    const g = canvas.getContext('2d');
    g.fillStyle = '#7d8a80';
    g.fillRect(0, 0, 480, 360);
    const random = seeded(11);
    for (let i = 0; i < 160; i++) {
        g.fillStyle = random() < 0.5 ? '#97a29a' : '#616c64';
        g.fillRect(random() * 480, random() * 360, 6 + random() * 10, 6 + random() * 10);
    }
    const ball = { x: 240 + 150 * Math.sin(t / 30), y: 130 + 50 * Math.sin(t / 19), r: 32 };
    g.fillStyle = '#d8281e';
    g.beginPath(); g.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffd7d0';
    g.fillRect(ball.x - 14, ball.y - 14, 10, 10);
    g.fillStyle = '#7a0d08';
    g.fillRect(ball.x + 4, ball.y + 6, 14, 8);
    g.fillStyle = '#1d4fa0';
    g.fillRect(((t * 3) % 600) - 80, 270, 70, 50);
    return ball;
}

/**
 * config.controls  as in lab()
 * config.create    (params, box) => { step(video|canvas, frameCanvas) => { canvas, text, data }, dispose() }
 */
function videoLab(config) {
    const HIDDEN = 'Camera stopped because the page was hidden.';
    const state = window.labState = { ready: false, frames: 0 };
    const frame = makeCanvas(480, 360);
    const output = makeCanvas(480, 360);
    const video = el('video', { muted: true, playsInline: true, loop: true });
    const status = el('p', { id: 'status', className: 'busy' }, 'Loading OpenCV.js (about 11 MB)...');
    status.setAttribute('role', 'status');
    const reading = el('div', { className: 'reading', hidden: true }, el('strong'), el('span'));
    const panel = el('div', { className: 'controls' });
    const bar = el('div', { className: 'bar' });
    let mode = null;
    let processor = null;
    let stream = null;
    let box = null;
    let t = 0;
    let timer = 0;
    let generation = 0;
    let times = [];
    let dragging = false;

    const controls = makeControls(config.controls, panel, (id) => { if (id === 'demo') { box = null; reset(); } });
    const reset = () => {
        if (processor) processor.dispose();
        processor = null;
    };
    const stop = (message) => {
        generation += 1;
        clearTimeout(timer);
        reset();
        if (stream) stream.getTracks().forEach((track) => track.stop());
        stream = null;
        video.pause();
        video.srcObject = null;
        if (video.src) URL.revokeObjectURL(video.src);
        video.removeAttribute('src');
        mode = null;
        state.mode = null;
        state.frames = 0;
        state.data = undefined;
        stopButton.disabled = true;
        if (message) status.textContent = message;
    };

    const begin = (kind) => {
        mode = state.mode = kind;
        state.frames = 0;
        t = 0;
        box = null;
        times = [];
        stopButton.disabled = false;
        status.className = '';
        reading.hidden = false;
        tick(generation);
    };

    function size(width, height) {
        const scale = Math.min(1, 480 / Math.max(width, height));
        frame.width = video.width = Math.round(width * scale);
        frame.height = video.height = Math.round(height * scale);
    }

    function tick(mine) {
        if (mine !== generation || !mode) return;
        const started = performance.now();
        try {
            if (mode === 'sample') {
                if (frame.width !== 480 || frame.height !== 360) { frame.width = 480; frame.height = 360; }
                state.truth = sampleFrame(frame, t++);
            } else {
                frame.getContext('2d').drawImage(video, 0, 0, frame.width, frame.height);
            }
            if (!processor) processor = config.create(controls.params, box, mode === 'sample' ? state.truth : null);
            const result = processor.step(mode === 'sample' ? null : video, frame);
            if (!dragging) {
                output.width = result.canvas.width;
                output.height = result.canvas.height;
                output.getContext('2d').drawImage(result.canvas, 0, 0);
            }
            times.push(performance.now() - started);
            if (times.length > 20) times.shift();
            const ms = times.reduce((a, b) => a + b, 0) / times.length;
            state.ms = ms;
            state.data = result.data;
            state.frames += 1;
            status.textContent = `${{ sample: 'Sample clip', camera: 'Camera', file: 'Video file' }[mode]}: frame ${state.frames}, ${ms.toFixed(0)} ms per frame`;
            reading.firstChild.textContent = result.text;
        } catch (error) {
            const text = errorText(error);
            console.error(text);
            state.error = text;
            stop(`This did not work in this build: ${text.slice(0, 200)}`);
            return;
        }
        timer = setTimeout(() => tick(mine), 30);
    }

    const sampleButton = el('button', { type: 'button', disabled: true, onclick: () => { stop(); begin('sample'); } }, 'Sample clip');
    const cameraButton = el('button', {
        type: 'button',
        disabled: true,
        onclick: async () => {
            stop('Waiting for camera permission...');
            const mine = generation;
            try {
                const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
                if (mine !== generation) { media.getTracks().forEach((track) => track.stop()); return; }
                stream = state.stream = media;
                if (document.hidden) { stop(HIDDEN); return; }
                media.getVideoTracks()[0].onended = () => { if (mine === generation) stop('The camera was disconnected.'); };
                video.srcObject = stream;
                await video.play();
                if (mine !== generation) return;
                size(video.videoWidth, video.videoHeight);
                begin('camera');
            } catch (error) {
                if (mine !== generation) return;
                console.warn(error);
                stop('Camera not available or permission refused.');
            }
        }
    }, 'Start camera');
    const file = el('input', { type: 'file', accept: 'video/*', disabled: true, id: 'file0' });
    file.onchange = async () => {
        const chosen = file.files[0];
        if (!chosen) return;
        file.value = '';
        stop('Opening video...');
        const mine = generation;
        try {
            video.src = URL.createObjectURL(chosen);
            await video.play();
            if (mine !== generation) return;
            size(video.videoWidth, video.videoHeight);
            begin('file');
        } catch (error) {
            if (mine !== generation) return;
            console.warn(error);
            stop('This browser cannot play that video. Try an MP4 (H.264) or WebM.');
        }
    };
    const stopButton = el('button', { type: 'button', disabled: true, onclick: () => stop('Stopped. The camera is off.') }, 'Stop');
    bar.append(sampleButton, cameraButton, el('label', { className: 'pick' }, 'Upload video', file), stopButton);

    if (config.selectable) {
        addPointer(output, { onBox: (r) => { dragging = false; box = r; reset(); } });
        output.addEventListener('pointerdown', () => { dragging = true; });
        output.addEventListener('pointerup', () => { dragging = false; });
    }
    $('#app').append(panel, bar, status, reading, el('div', { className: 'views one' }, el('figure', {}, el('figcaption', {}, 'Output'), output)));

    addEventListener('pagehide', () => stop());
    document.addEventListener('visibilitychange', () => { if (document.hidden && stream) stop(HIDDEN); });

    loadOpenCv('./js/lib/opencv.js').then(() => {
        state.ready = true;
        status.className = '';
        status.textContent = 'Ready. Play the sample clip, start the camera or upload a video.';
        [sampleButton, cameraButton, file].forEach((node) => { node.disabled = false; });
    }).catch((error) => {
        console.error(error);
        status.className = '';
        status.textContent = 'Could not load OpenCV.js. Reload to try again.';
    });
}
