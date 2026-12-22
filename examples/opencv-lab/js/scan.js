'use strict';

function textPage() {
    const page = makeCanvas(800, 1000, '#fff');
    const g = page.getContext('2d');
    g.fillStyle = '#222';
    g.font = 'bold 44px sans-serif';
    g.fillText('MEETING NOTES (sample)', 60, 100);
    g.font = '28px sans-serif';
    for (let i = 0; i < 17; i++) g.fillText(`Line ${i + 1}: the quick brown fox jumps over 123.`, 60, 180 + i * 46);
    return page;
}

/** The page photographed under a strong shadow. `truth` is the clean page. */
function shadowSample() {
    const clean = textPage();
    const photo = copyCanvas(clean);
    const g = photo.getContext('2d');
    g.globalCompositeOperation = 'multiply';
    const fade = g.createLinearGradient(0, 0, 800, 1000);
    fade.addColorStop(0, '#f4ead2');
    fade.addColorStop(0.5, '#b9b09c');
    fade.addColorStop(1, '#55504a');
    g.fillStyle = fade;
    g.fillRect(0, 0, 800, 1000);
    return { images: [photo], truth: { clean } };
}

function scan([image]) {
    return withMats((keep) => {
        const source = keep(cv.imread(image));
        const gray = keep(new cv.Mat());
        cv.cvtColor(source, gray, cv.COLOR_RGBA2GRAY);
        cv.GaussianBlur(gray, gray, new cv.Size(3, 3), 0);
        const out = keep(new cv.Mat());
        const block = Math.max(15, Math.round(Math.max(gray.cols, gray.rows) / 40)) | 1;
        cv.adaptiveThreshold(gray, out, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, cv.THRESH_BINARY, block, 15);
        const ink = 1 - cv.countNonZero(out) / (out.rows * out.cols);
        const canvas = matToCanvas(out);
        return {
            summary: `Scan ready: ${(ink * 100).toFixed(1)}% of the page is black ink.`,
            details: [`Each pixel is compared with its own neighbourhood (${block} px), so shadows drop out.`],
            views: [{ title: 'Photo', canvas: copyCanvas(image) }, { title: 'Scan', canvas }],
            data: { ink, output: canvas }
        };
    });
}

lab({ samples: [{ label: 'Sample: shadowed page', make: shadowSample }], run: scan });
