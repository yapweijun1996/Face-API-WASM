'use strict';

function button(g, label, x, y, color) {
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(x, y, 170, 56, 12);
    g.fill();
    g.fillStyle = '#fff';
    g.font = 'bold 24px sans-serif';
    g.textAlign = 'center';
    g.fillText(label, x + 85, y + 36);
    g.textAlign = 'left';
}

function screenSample() {
    const screen = makeCanvas(900, 640, '#eef0f3');
    const g = screen.getContext('2d');
    g.fillStyle = '#24324a';
    g.fillRect(0, 0, 900, 70);
    g.fillStyle = '#fff';
    g.font = 'bold 26px sans-serif';
    g.fillText('Sample Notes App', 30, 45);
    g.fillStyle = '#fff';
    g.fillRect(30, 100, 840, 400);
    g.fillStyle = '#556';
    g.font = '22px sans-serif';
    ['Shopping list (made up)', 'Ideas for the weekend', 'Test notes'].forEach((t, i) => g.fillText(t, 60, 160 + i * 60));
    button(g, 'Delete', 60, 540, '#b23b3b');
    button(g, 'Share', 430, 540, '#4a6fb5');
    button(g, 'Save', 660, 540, '#1f7a54');
    const template = makeCanvas(170, 56);
    template.getContext('2d').drawImage(screen, 660, 540, 170, 56, 0, 0, 170, 56);
    return { images: [screen, template], truth: { matches: [{ x: 660, y: 540, width: 170, height: 56 }] } };
}

const GOOD_MATCH = 0.8;

function findTemplate([screen, template]) {
    return withMats((keep) => {
        const scale = Math.min(1, 1200 / Math.max(screen.width, screen.height));
        const load = (image, factor) => {
            const source = keep(cv.imread(image));
            const gray = keep(new cv.Mat());
            cv.cvtColor(source, gray, cv.COLOR_RGBA2GRAY);
            const size = new cv.Size(Math.max(1, Math.round(gray.cols * factor)), Math.max(1, Math.round(gray.rows * factor)));
            if (factor !== 1) cv.resize(gray, gray, size, 0, 0, factor < 1 ? cv.INTER_AREA : cv.INTER_LINEAR);
            return gray;
        };
        const haystack = load(screen, scale);
        const mean = keep(new cv.Mat());
        const deviation = keep(new cv.Mat());
        cv.meanStdDev(load(template, 1), mean, deviation);
        const views = [{ title: 'Screenshot', canvas: copyCanvas(screen) }, { title: 'Looking for', canvas: copyCanvas(template) }];
        const none = (summary) => ({ summary, views, data: { matches: [], score: 0 } });
        if (deviation.doubleAt(0, 0) < 3) return none('The template is a flat colour, so it cannot be located. Crop one with text or an edge.');

        let best = null;
        for (let step = 12; step <= 32; step++) {
            const size = step / 20; // 0.6x to 1.6x in 0.05 steps
            const needle = load(template, scale * size);
            if (needle.cols > haystack.cols || needle.rows > haystack.rows || Math.min(needle.cols, needle.rows) < 8) continue;
            const scores = keep(new cv.Mat());
            cv.matchTemplate(haystack, needle, scores, cv.TM_CCOEFF_NORMED);
            const { maxVal } = cv.minMaxLoc(scores);
            // Prefer the original size when scores are equal.
            if (!best || maxVal > best.score + 0.001 || (size === 1 && maxVal >= best.score - 0.001)) {
                best = { score: maxVal, scores, size, width: needle.cols, height: needle.rows };
            }
        }
        if (!best) return none('The template is larger than the screenshot.');

        // Take every peak above the bar, blanking each one before looking for the next.
        const matches = [];
        const { scores, width, height } = best;
        while (matches.length < 20) {
            const { maxVal, maxLoc } = cv.minMaxLoc(scores);
            if (!(maxVal >= GOOD_MATCH)) break;
            matches.push({ x: maxLoc.x / scale, y: maxLoc.y / scale, width: width / scale, height: height / scale, score: maxVal });
            cv.rectangle(scores, new cv.Point(maxLoc.x - width / 2, maxLoc.y - height / 2), new cv.Point(maxLoc.x + width / 2, maxLoc.y + height / 2), new cv.Scalar(-1), -1);
        }
        const g = views[0].canvas.getContext('2d');
        matches.forEach((m, i) => drawBox(g, m, `${i + 1}: ${Math.round(m.score * 100)}%`));
        const top = matches[0];
        return {
            summary: top
                ? `Found ${matches.length} match${matches.length === 1 ? '' : 'es'}. Best centre: x ${Math.round(top.x + top.width / 2)}, y ${Math.round(top.y + top.height / 2)}.`
                : 'Not found.',
            details: [`Best similarity ${Math.round(best.score * 100)}% at ${best.size.toFixed(2)}x size (${GOOD_MATCH * 100}% or more counts as found).`],
            views,
            data: { matches, score: best.score, size: best.size }
        };
    });
}

lab({ inputs: ['Upload screenshot', 'Upload button crop'], samples: [{ label: 'Sample: find "Save"', make: screenSample }], run: findTemplate });
