/**
 * Download.js
 * -----------
 * Downloads with real progress. Servers may compress a file, so Content-Length
 * cannot be compared with the bytes received; the unpacked sizes are listed here
 * (Download.test.js checks them against the files).
 */
(function (root) {
    'use strict';

    const SIZES = {
        'models/ssd_mobilenetv1_model.bin': 5616957,
        'models/face_landmark_68_model.bin': 356840,
        'models/face_recognition_model.bin': 6444032,
        'models/sface/face_recognition_sface_int8.onnx': 9896933,
        'js/lib/ort/ort-wasm-simd-threaded.wasm': 14848852
    };

    const sizeOf = (paths) => paths.reduce((sum, path) => sum + SIZES[path], 0);

    /** Read a response, calling onBytes with the length of each piece as it arrives. */
    async function read(response, onBytes) {
        if (!response.ok) throw new Error(`Could not download ${response.url} (${response.status})`);
        const reader = response.body.getReader();
        const chunks = [];
        let length = 0;
        for (let part = await reader.read(); !part.done; part = await reader.read()) {
            chunks.push(part.value);
            length += part.value.length;
            onBytes(part.value.length);
        }
        const data = new Uint8Array(length);
        chunks.reduce((at, chunk) => {
            data.set(chunk, at);
            return at + chunk.length;
        }, 0);
        return data;
    }

    /**
     * Fetch a whole file. Gives up with a TimeoutError when nothing has arrived for
     * api.idleMs, so a stalled connection cannot keep the page waiting for ever.
     * A slow download that keeps moving is never cut off.
     */
    async function get(url, onBytes, { init, fetchFn = root.fetch } = {}) {
        const controller = new AbortController();
        let timer;
        const wait = () => {
            clearTimeout(timer);
            timer = setTimeout(() => controller.abort(new DOMException('Download stopped', 'TimeoutError')), api.idleMs);
        };
        wait();
        try {
            const response = await fetchFn(url, { ...init, signal: controller.signal });
            return await read(response, (bytes) => {
                wait();
                onBytes(bytes);
            });
        } finally {
            clearTimeout(timer);
        }
    }

    /** Whole percent, held at 100 even if a file turns out larger than listed. */
    const percent = (received, total) => Math.min(100, Math.floor((received / total) * 100));

    const api = { SIZES, sizeOf, read, get, percent, idleMs: 60000 };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.Download = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
