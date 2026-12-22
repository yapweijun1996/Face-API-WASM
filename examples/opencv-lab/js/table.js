'use strict';

function tableSample() {
    const page = makeCanvas(900, 640, '#fbfaf6');
    const g = page.getContext('2d');
    const xs = [60, 340, 480, 660, 840];
    const ys = [110, 190, 260, 330, 400, 470];
    g.fillStyle = '#111';
    g.font = 'bold 32px sans-serif';
    g.fillText('Stock list (sample data)', 60, 70);
    xs.forEach((x) => g.fillRect(x - 1, ys[0] - 1, 3, ys[5] - ys[0] + 3));
    ys.forEach((y) => g.fillRect(xs[0] - 1, y - 1, xs[4] - xs[0] + 3, 3));
    const text = [['Item', 'Qty', 'Price', 'Total'], ['Blue widget', '4', '2.50', '10.00'], ['Red widget', '2', '3.00', '6.00'], ['Green gear', '7', '1.00', '7.00'], ['Spare bolt', '20', '0.10', '2.00']];
    g.font = '26px sans-serif';
    const cells = [];
    text.forEach((row, r) => row.forEach((value, c) => {
        g.fillText(value, xs[c] + 14, (ys[r] + ys[r + 1]) / 2 + 9);
        cells.push({ x: xs[c], y: ys[r], width: xs[c + 1] - xs[c], height: ys[r + 1] - ys[r] });
    }));
    return { images: [page], truth: { rows: 5, columns: 4, cells } };
}

function cutTable([image]) {
    return withMats((keep) => {
        const source = keep(cv.imread(image));
        const gray = keep(new cv.Mat());
        cv.cvtColor(source, gray, cv.COLOR_RGBA2GRAY);
        const ink = keep(new cv.Mat());
        cv.adaptiveThreshold(gray, ink, 255, cv.ADAPTIVE_THRESH_MEAN_C, cv.THRESH_BINARY_INV, 31, 12);

        // Keep only long straight runs: opening with a thin kernel removes text.
        const lines = (width, height) => {
            const kernel = keep(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(width, height)));
            const out = keep(new cv.Mat());
            cv.morphologyEx(ink, out, cv.MORPH_OPEN, kernel);
            return out;
        };
        const horizontal = lines(Math.max(20, Math.round(ink.cols / 20)), 1);
        const vertical = lines(1, Math.max(20, Math.round(ink.rows / 20)));
        const grid = keep(new cv.Mat());
        cv.bitwise_or(horizontal, vertical, grid);
        cv.dilate(grid, grid, keep(cv.Mat.ones(3, 3, cv.CV_8U)));

        // Cells are the roughly rectangular holes in the grid.
        const holes = keep(new cv.Mat());
        cv.bitwise_not(grid, holes);
        const labels = keep(new cv.Mat());
        const stats = keep(new cv.Mat());
        const count = cv.connectedComponentsWithStats(holes, labels, stats, keep(new cv.Mat()), 4, cv.CV_32S);
        const cells = [];
        for (let i = 1; i < count; i++) {
            const [x, y, width, height, area] = [0, 1, 2, 3, 4].map((k) => stats.intAt(i, k));
            const outside = x === 0 || y === 0 || x + width === ink.cols || y + height === ink.rows;
            if (!outside && width > 12 && height > 12 && area > width * height * 0.85) cells.push({ x, y, width, height });
        }

        // Group into rows by top edge, then left to right.
        cells.sort((a, b) => a.y - b.y);
        const rows = [];
        cells.forEach((cell) => {
            const row = rows[rows.length - 1];
            if (row && Math.abs(cell.y - row[0].y) < row[0].height / 2) row.push(cell);
            else rows.push([cell]);
        });
        rows.forEach((row) => row.sort((a, b) => a.x - b.x));
        const ordered = rows.flat();
        const columns = Math.max(0, ...rows.map((row) => row.length));

        const marked = copyCanvas(image);
        const g = marked.getContext('2d');
        ordered.forEach((cell, i) => drawBox(g, cell, undefined, '#0a7cff'));
        g.fillStyle = '#e5004c';
        g.font = `bold ${Math.max(12, Math.round(image.width / 60))}px sans-serif`;
        g.textAlign = 'right';
        ordered.forEach((cell, i) => g.fillText(i + 1, cell.x + cell.width - 4, cell.y + cell.height - 5));
        const linesOnly = keep(new cv.Mat());
        cv.bitwise_not(grid, linesOnly);
        return {
            summary: ordered.length ? `${ordered.length} cells found in ${rows.length} rows, up to ${columns} columns.` : 'No ruled table found.',
            details: ordered.length ? ['Cells are numbered left to right, top to bottom, and cut out below.'] : [],
            views: [{ title: 'Cells', canvas: marked }, { title: 'Detected lines', canvas: matToCanvas(linesOnly) }],
            crops: ordered.slice(0, 200).map((c) => {
                const crop = makeCanvas(c.width, c.height);
                crop.getContext('2d').drawImage(image, c.x, c.y, c.width, c.height, 0, 0, c.width, c.height);
                return crop;
            }),
            data: { cells: ordered, rows: rows.length, columns }
        };
    });
}

lab({ samples: [{ label: 'Sample: table', make: tableSample }], run: cutTable });
