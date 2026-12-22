/* Runs OpenCV.js, YuNet and SFace off the main thread. One { images } in, one { faces } out. */
'use strict';

importScripts('./common.js', '../../../js/core/SFace.js', './face-core.js');

const ready = (async () => {
    importScripts('./lib/opencv.js');
    await openCvReady();
    return loadNets('../');
})();
ready.catch((error) => postMessage({ failed: errorText(error) }));

onmessage = async ({ data }) => {
    let nets;
    try { nets = await ready; } catch { return; } // already reported
    try {
        postMessage({ faces: describeAll(data.images, nets) });
    } catch (error) {
        postMessage({ error: errorText(error) });
    }
};
