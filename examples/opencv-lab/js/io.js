/* Video and camera frames read with cv.VideoCapture, processed live. */
'use strict';

videoLab({
    controls: [
        { id: 'demo', label: 'Effect', options: [['adjust', 'Brightness and contrast'], ['gray', 'Gray'], ['blur', 'Blur'], ['edges', 'Edges']] },
        { id: 'brightness', label: 'Brightness', min: -100, max: 100, value: 20, show: ['adjust'] },
        { id: 'contrast', label: 'Contrast %', min: 50, max: 250, value: 120, show: ['adjust'] },
        { id: 'size', label: 'Blur size', min: 3, max: 31, step: 2, value: 9, show: ['blur'] },
        { id: 'low', label: 'Edge threshold', min: 10, max: 200, value: 60, show: ['edges'] }
    ],
    create(params) {
        const canvas = makeCanvas(1, 1);
        let capture = null;
        return {
            step(video, frame) {
                return withMats((keep) => {
                    let src;
                    if (video) {
                        capture = capture || new cv.VideoCapture(video);
                        src = keep(new cv.Mat(video.height, video.width, cv.CV_8UC4));
                        capture.read(src);
                    } else {
                        src = keep(cv.imread(frame));
                    }
                    const out = keep(new cv.Mat());
                    if (params.demo === 'adjust') cv.convertScaleAbs(src, out, params.contrast / 100, params.brightness);
                    else if (params.demo === 'blur') cv.GaussianBlur(src, out, new cv.Size(params.size, params.size), 0);
                    else {
                        cv.cvtColor(src, out, cv.COLOR_RGBA2GRAY);
                        if (params.demo === 'edges') cv.Canny(out, out, params.low, params.low * 2.5);
                    }
                    // convertScaleAbs also scales alpha, so force the frame opaque.
                    if (out.channels() === 4) for (let i = 3; i < out.data.length; i += 4) out.data[i] = 255;
                    cv.imshow(canvas, out);
                    const mean = cv.mean(out)[0];
                    return { canvas, text: `${src.cols} x ${src.rows} frames, average output level ${mean.toFixed(0)}.`, data: { mean, width: src.cols, height: src.rows, viaCapture: !!video } };
                });
            },
            dispose() {}
        };
    }
});
