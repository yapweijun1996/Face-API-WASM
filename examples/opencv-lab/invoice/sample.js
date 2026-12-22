/* Made-up invoices photographed at an angle, with the true corners for checking. */
'use strict';

const CASES = {
    tilted: { table: '#5b4632', corners: [[190, 150], [890, 230], [830, 1230], [110, 1120]] },
    steep: { table: '#2f3437', corners: [[320, 260], [760, 270], [960, 1180], [90, 1160]] },
    rotated: { table: '#44413c', corners: [[360, 80], [950, 370], [590, 1250], [50, 930]] },
    shadow: { table: '#5b4632', corners: [[170, 170], [900, 190], [880, 1210], [140, 1180]], shadow: true },
    paleTable: { table: '#cfcac0', corners: [[190, 150], [890, 230], [830, 1230], [110, 1120]] }
};

function invoicePage() {
    const page = document.createElement('canvas');
    page.width = 700;
    page.height = 990;
    const g = page.getContext('2d');
    g.fillStyle = '#fbfaf6';
    g.fillRect(0, 0, 700, 990);
    g.fillStyle = '#1b1b1b';
    g.font = 'bold 44px sans-serif';
    g.fillText('INVOICE', 50, 90);
    g.font = '22px sans-serif';
    g.fillText('Example Trading (sample data)', 50, 140);
    g.fillText('No. INV-0001', 480, 90);
    g.fillRect(50, 190, 600, 3);
    [['Item', 'Qty', 'Amount'], ['Paper A4', '10', '45.00'], ['Toner', '2', '130.00'], ['Stapler', '4', '22.00'], ['Folder', '25', '37.50']]
        .forEach(([a, b, c], i) => {
            const y = 240 + i * 55;
            g.fillText(a, 60, y);
            g.fillText(b, 390, y);
            g.fillText(c, 530, y);
            g.fillRect(50, y + 18, 600, 1);
        });
    g.font = 'bold 28px sans-serif';
    g.fillText('TOTAL   234.50', 400, 600);
    return page;
}

/** A 1080x1350 "photo" of the invoice. */
function samplePhoto(name) {
    const { table, corners, shadow } = CASES[name];
    const photo = document.createElement('canvas');
    photo.width = 1080;
    photo.height = 1350;
    const g = photo.getContext('2d', { willReadFrequently: true });
    g.fillStyle = table;
    g.fillRect(0, 0, 1080, 1350);
    for (let i = 0; i < 1350; i += 9) {
        g.fillStyle = i % 2 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
        g.fillRect(0, i, 1080, 4);
    }
    const page = invoicePage();
    const from = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, page.width, 0, page.width, page.height, 0, page.height]);
    const to = cv.matFromArray(4, 1, cv.CV_32FC2, corners.flat());
    const matrix = cv.getPerspectiveTransform(from, to);
    const paper = cv.imread(page);
    const warped = new cv.Mat();
    cv.warpPerspective(paper, warped, matrix, new cv.Size(1080, 1350), cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar(0, 0, 0, 0));
    const layer = document.createElement('canvas');
    cv.imshow(layer, warped);
    g.drawImage(layer, 0, 0);
    [from, to, matrix, paper, warped].forEach((m) => m.delete());
    if (shadow) {
        const fade = g.createLinearGradient(0, 0, 1080, 1350);
        fade.addColorStop(0.35, 'rgba(0,0,0,0)');
        fade.addColorStop(0.65, 'rgba(0,0,0,0.55)');
        g.fillStyle = fade;
        g.fillRect(0, 0, 1080, 1350);
    }
    return { photo, truth: corners.map(([x, y]) => ({ x, y })) };
}
